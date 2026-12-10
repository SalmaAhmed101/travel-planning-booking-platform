// Owner: M7 (Req: BLG-01, BLG-04, BLG-08, BLG-10, GEN-02, GEN-03, GEN-16).
'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { ApiError, apiFetch } from '@/lib/api';
import { setFieldErrors } from '@/lib/forms';
import type { UploadedImage } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { TextArea } from '@/components/ui/TextArea';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import { ImageUploader } from './ImageUploader';
import { type BlogImage, type BlogPost, imageId } from './blog-utils';

const MAX_TAGS = 5;
const MAX_TAG_LENGTH = 30;
const MAX_IMAGES = 5;

const postSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required.')
    .max(150, 'Title must be 150 characters or fewer.'),
  content: z
    .string()
    .trim()
    .min(1, 'Content is required.')
    .max(10000, 'Content must be 10,000 characters or fewer.'),
});

type PostFormValues = z.infer<typeof postSchema>;

interface StagedImage {
  id: string;
  file: File;
  url: string;
  filename: string;
}

function toUploadedImages(images?: BlogImage[]): UploadedImage[] {
  return (images ?? []).map((img) => ({
    id: imageId(img),
    url: img.url,
    filename: (img as { filename?: string }).filename,
  }));
}

async function uploadOnePostImage(
  postId: string,
  file: File,
): Promise<UploadedImage[]> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await apiFetch<{ images: BlogImage[] }>(
    `/api/posts/${postId}/images`,
    { method: 'POST', body: formData },
  );
  return toUploadedImages(res.images);
}

export function PostEditor({
  mode,
  initialPost,
}: {
  mode: 'create' | 'edit';
  initialPost?: BlogPost;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();

  const [tags, setTags] = useState<string[]>(initialPost?.tags ?? []);
  const [tagDraft, setTagDraft] = useState('');
  const [tagError, setTagError] = useState<string | null>(null);

  const [images, setImages] = useState<UploadedImage[]>(() =>
    toUploadedImages(initialPost?.images),
  );
  const [staged, setStaged] = useState<StagedImage[]>([]);
  const stagedRef = useRef<StagedImage[]>([]);
  stagedRef.current = staged;

  const [submittingStatus, setSubmittingStatus] = useState<
    'DRAFT' | 'PUBLISHED' | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    return () => {
      for (const item of stagedRef.current) {
        URL.revokeObjectURL(item.url);
      }
    };
  }, []);

  const form = useForm<PostFormValues>({
    resolver: zodResolver(postSchema),
    defaultValues: {
      title: initialPost?.title ?? '',
      content: initialPost?.content ?? '',
    },
  });

  const { errors } = form.formState;
  const titleLength = (useWatch({ control: form.control, name: 'title' }) ?? '').length;

  function addTag() {
    const normalized = tagDraft.trim().replace(/^#+/, '').toLowerCase();
    setTagError(null);
    if (!normalized) return;
    if (normalized.length > MAX_TAG_LENGTH) {
      setTagError(`Each tag must be ${MAX_TAG_LENGTH} characters or fewer.`);
      return;
    }
    if (tags.includes(normalized)) {
      setTagError(`Tag "#${normalized}" is already added.`);
      return;
    }
    if (tags.length >= MAX_TAGS) {
      setTagError(`You can add at most ${MAX_TAGS} tags.`);
      return;
    }
    setTags((prev) => [...prev, normalized]);
    setTagDraft('');
  }

  function removeTag(tag: string) {
    setTags((prev) => prev.filter((t) => t !== tag));
    setTagError(null);
  }

  async function handleUpload(files: File[]) {
    if (mode === 'edit' && initialPost) {
      let latest = images;
      for (const file of files) {
        latest = await uploadOnePostImage(initialPost._id, file);
      }
      setImages(latest);
      toast.success(
        files.length === 1 ? 'Image uploaded.' : 'Images uploaded.',
      );
      return;
    }

    const nextStaged: StagedImage[] = files.map((file, idx) => ({
      id: `staged-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      url: URL.createObjectURL(file),
      filename: file.name,
    }));
    setStaged((prev) => [...prev, ...nextStaged]);
  }

  async function handleRemoveImage(id: string) {
    if (mode === 'edit' && initialPost) {
      const res = await apiFetch<{ images: BlogImage[] }>(
        `/api/posts/${initialPost._id}/images/${id}`,
        { method: 'DELETE' },
      );
      setImages(toUploadedImages(res.images));
      toast.success('Image removed.');
      return;
    }

    setStaged((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((s) => s.id !== id);
    });
  }

  async function submitWithStatus(status: 'DRAFT' | 'PUBLISHED') {
    const valid = await form.trigger();
    if (!valid) return;

    const values = form.getValues();
    setSubmittingStatus(status);
    form.clearErrors('root');

    try {
      if (mode === 'create') {
        const created = await apiFetch<BlogPost>('/api/posts', {
          method: 'POST',
          json: {
            title: values.title.trim(),
            content: values.content.trim(),
            status,
            tags,
          },
        });

        let uploadFailed = false;
        for (const item of staged) {
          try {
            await uploadOnePostImage(created._id, item.file);
          } catch (uploadErr) {
            uploadFailed = true;
            toast.error(
              uploadErr instanceof ApiError
                ? `Post saved, but "${item.filename}" failed: ${uploadErr.message}`
                : `Post saved, but "${item.filename}" failed to upload.`,
            );
          }
        }

        if (uploadFailed) {
          router.push(`/blog/${created._id}/edit`);
          router.refresh();
          return;
        }

        toast.success(
          status === 'PUBLISHED' ? 'Post published!' : 'Draft saved!',
        );
        router.push(status === 'PUBLISHED' ? `/blog/${created._id}` : '/blog/mine');
        router.refresh();
        return;
      }

      if (initialPost) {
        const updated = await apiFetch<BlogPost>(`/api/posts/${initialPost._id}`, {
          method: 'PATCH',
          json: {
            title: values.title.trim(),
            content: values.content.trim(),
            status,
            tags,
          },
        });
        toast.success(
          status === 'PUBLISHED' ? 'Post published!' : 'Draft saved!',
        );
        router.push(`/blog/${updated._id}`);
        router.refresh();
      }
    } catch (err) {
      setFieldErrors(form, err);
      toast.error(
        err instanceof ApiError ? err.message : 'Could not save post.',
      );
    } finally {
      setSubmittingStatus(null);
    }
  }

  async function handleDelete() {
    if (!initialPost) return;
    const ok = await confirm({
      title: 'Delete this post?',
      message:
        'The post, its comments and its likes will be removed. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;

    setDeleting(true);
    try {
      await apiFetch(`/api/posts/${initialPost._id}`, { method: 'DELETE' });
      toast.success('Post deleted.');
      router.push('/blog/mine');
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not delete post.',
      );
      setDeleting(false);
    }
  }

  const displayedImages: UploadedImage[] =
    mode === 'edit'
      ? images
      : staged.map((s) => ({ id: s.id, url: s.url, filename: s.filename }));

  const busy = submittingStatus !== null || deleting;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submitWithStatus(initialPost?.status ?? 'PUBLISHED');
      }}
      noValidate
      className="space-y-6"
    >
      {initialPost?.isHidden && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <Badge variant="danger">Hidden</Badge>
          <span>
            This post was hidden by a moderator and is not visible to other users.
          </span>
        </div>
      )}

      {errors.root?.message && (
        <p
          role="alert"
          className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          {errors.root.message}
        </p>
      )}

      <div>
        <FormField
          label="Title"
          htmlFor="post-title"
          required
          error={errors.title?.message}
        >
          <Input
            id="post-title"
            maxLength={150}
            placeholder="e.g. Three unforgettable days in Cairo"
            hasError={!!errors.title}
            {...form.register('title')}
          />
        </FormField>
        <p className="mt-1 text-right text-xs text-muted">{titleLength} / 150</p>
      </div>

      <FormField
        label="Story"
        htmlFor="post-content"
        required
        error={errors.content?.message}
      >
        <TextArea
          id="post-content"
          rows={10}
          maxLength={10000}
          placeholder="Share your travel experience, tips, and highlights..."
          hasError={!!errors.content}
          {...form.register('content')}
        />
      </FormField>

      <div className="space-y-2">
        <FormField
          label={`Tags (${tags.length}/${MAX_TAGS})`}
          htmlFor="post-tag-input"
          hint={`Optional. Press Enter or Add to include up to ${MAX_TAGS} tags (max ${MAX_TAG_LENGTH} chars each).`}
          error={tagError ?? undefined}
        >
          <div className="flex gap-2">
            <Input
              id="post-tag-input"
              value={tagDraft}
              maxLength={MAX_TAG_LENGTH}
              disabled={tags.length >= MAX_TAGS || busy}
              placeholder="e.g. egypt"
              onChange={(e) => {
                setTagDraft(e.target.value);
                if (tagError) setTagError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag();
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={tags.length >= MAX_TAGS || !tagDraft.trim() || busy}
              onClick={addTag}
            >
              Add tag
            </Button>
          </div>
        </FormField>

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs font-medium text-foreground"
              >
                #{tag}
                <button
                  type="button"
                  aria-label={`Remove tag ${tag}`}
                  disabled={busy}
                  onClick={() => removeTag(tag)}
                  className="rounded-full p-0.5 text-muted hover:text-danger"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">
          Images (optional, up to {MAX_IMAGES})
        </p>
        <ImageUploader
          value={displayedImages}
          max={MAX_IMAGES}
          onUpload={handleUpload}
          onRemove={handleRemoveImage}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            loading={submittingStatus === 'DRAFT'}
            disabled={busy}
            onClick={() => void submitWithStatus('DRAFT')}
          >
            Save as draft
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={submittingStatus === 'PUBLISHED'}
            disabled={busy}
            onClick={() => void submitWithStatus('PUBLISHED')}
          >
            Publish
          </Button>
          <Link
            href={mode === 'edit' && initialPost ? `/blog/${initialPost._id}` : '/blog'}
            className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface-muted hover:text-foreground"
          >
            Cancel
          </Link>
        </div>

        {mode === 'edit' && initialPost && (
          <Button
            type="button"
            variant="danger"
            loading={deleting}
            disabled={busy}
            onClick={() => void handleDelete()}
          >
            Delete post
          </Button>
        )}
      </div>
    </form>
  );
}