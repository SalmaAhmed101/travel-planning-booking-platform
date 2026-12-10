import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { Comment, CommentDocument } from './schemas/comment.schema';
import { PostLike, PostLikeDocument } from './schemas/post-like.schema';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { PostStatus, Role } from '../common/enums';
import { paginate } from '../common/utils/paginate.util';
import { CreatePostDto } from './dto/create-post.dto';
import { ListPostsQueryDto } from './dto/list-posts-query.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { Post, PostDocument } from './schemas/post.schema';

@Injectable()
export class PostsService {
  constructor(
    @InjectModel(Post.name) private readonly postModel: Model<PostDocument>,
    @InjectModel(Comment.name)
    private readonly commentModel: Model<CommentDocument>,
    @InjectModel(PostLike.name)
    private readonly likeModel: Model<PostLikeDocument>,
  ) {}

  // BLG-01
  async create(userId: string, dto: CreatePostDto) {
    const status = dto.status ?? PostStatus.DRAFT;
    const created = await this.postModel.create({
      authorId: new Types.ObjectId(userId),
      title: dto.title,
      content: dto.content,
      status,
      tags: this.normalizeTags(dto.tags),
      publishedAt: status === PostStatus.PUBLISHED ? new Date() : null,
    });
    return this.output(created._id);
  }

    // BLG-02 + BLG-09: published, not hidden, public. With ?q= the results
  // are ranked by interactions (likes + comments), most popular first.
  async listPublished(query: ListPostsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const filter: Record<string, any> = {
      status: PostStatus.PUBLISHED,
      isHidden: false,
    };
    if (query.tag) filter.tags = query.tag.trim().toLowerCase();

    const q = query.q?.trim();
    if (!q) return this.runList(filter, { publishedAt: -1 }, page, pageSize);

    const regex = new RegExp(this.escapeRegex(q), 'i');
    filter.$or = [{ title: regex }, { content: regex }, { tags: regex }];
    return this.runRankedList(filter, page, pageSize);
  }

  // BLG-03: my posts including drafts
  async listMine(userId: string, query: ListPostsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const filter: Record<string, any> = {
      authorId: new Types.ObjectId(userId),
    };
    if (query.status) filter.status = query.status;
    if (query.tag) filter.tags = query.tag.trim().toLowerCase();
    return this.runList(filter, { createdAt: -1 }, page, pageSize);
  }

  // BLG-02: drafts and hidden posts are only visible to their author or an admin
  async findOne(id: Types.ObjectId, user?: AuthUser) {
    const post: any = await this.postModel
      .findById(id)
      .populate('authorId', 'fullName')
      .lean();
    if (!post) throw new NotFoundException('Post not found');

    const authorId = String(post.authorId?._id ?? post.authorId);
    const isPublic = post.status === PostStatus.PUBLISHED && !post.isHidden;
    const isOwner = !!user && String(user.id) === authorId;
    const isAdmin = !!user && user.role === Role.ADMIN;
    if (!isPublic && !isOwner && !isAdmin) {
      throw new NotFoundException('Post not found');
    }
    return this.toDto(post);
  }

  // BLG-04 / BLG-08
  async update(id: Types.ObjectId, userId: string, dto: UpdatePostDto) {
    const post = await this.findOwned(id, userId);
    if (dto.title !== undefined) post.title = dto.title;
    if (dto.content !== undefined) post.content = dto.content;
    if (dto.tags !== undefined) post.tags = this.normalizeTags(dto.tags);
    if (dto.status !== undefined && dto.status !== post.status) {
      post.status = dto.status;
      if (dto.status === PostStatus.PUBLISHED && !post.publishedAt) {
        post.publishedAt = new Date();
      }
    }
    await post.save();
    return this.output(post._id);
  }

  // BLG-04
  async remove(id: Types.ObjectId, userId: string) {
    const post = await this.findOwned(id, userId);
    await post.deleteOne();
    await this.commentModel.deleteMany({ postId: id });
    await this.likeModel.deleteMany({ postId: id });
    return { message: 'Post deleted' };
  }

    // GET /tags/:tag/posts
  async listByTag(tag: string, query: PaginationQueryDto) {
    return this.listPublished({ ...query, tag } as ListPostsQueryDto);
  }

    // BLG-12: public author page = author name + join date + published posts + public itineraries
  async getAuthorPage(authorId: Types.ObjectId, query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;

    const stub: any = await this.postModel.populate({ authorId } as any, {
      path: 'authorId',
      select: 'fullName createdAt',
    });
    const author = stub?.authorId;
    if (!author?._id) throw new NotFoundException('Author not found');

    const filter: Record<string, any> = {
      authorId,
      status: PostStatus.PUBLISHED,
      isHidden: false,
    };

    const [posts, rawItineraries] = await Promise.all([
      this.runList(filter, { publishedAt: -1 }, page, pageSize),
      this.postModel.db
        .collection('itineraries')
        .find(
          {
            ownerId: authorId,
            visibility: 'PUBLIC',
            isHidden: false,
          },
          {
            projection: {
              title: 1,
              countries: 1,
              startDate: 1,
              days: 1,
              createdAt: 1,
            },
          },
        )
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray(),
    ]);

    const itineraries = rawItineraries.map((it: any) => ({
      id: String(it._id),
      title: it.title,
      countries: Array.isArray(it.countries) ? it.countries : [],
      startDate: it.startDate ?? '',
      daysCount: Array.isArray(it.days) ? it.days.length : 0,
    }));

    return {
      author: {
        id: author._id,
        fullName: author.fullName ?? null,
        joinDate: author.createdAt ?? null,
      },
      posts,
      itineraries,
    };
  }
  // BLG-09: ranked by likes + comments, then newest
  private async runRankedList(
    filter: Record<string, any>,
    page: number,
    pageSize: number,
  ) {
    const [items, total] = await Promise.all([
      this.postModel.aggregate([
        { $match: filter },
        {
          $addFields: {
            interactions: { $add: ['$likeCount', '$commentCount'] },
          },
        },
        { $sort: { interactions: -1, publishedAt: -1 } },
        { $skip: (page - 1) * pageSize },
        { $limit: pageSize },
      ]),
      this.postModel.countDocuments(filter),
    ]);
    const populated: any[] = await this.postModel.populate(items, {
      path: 'authorId',
      select: 'fullName',
    });
    return paginate(
      populated.map((p) => this.toDto(p)),
      total,
      page,
      pageSize,
    );
  }

  // so a search like "(" or "*" can't break the regex
  private escapeRegex(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // ---- helpers ----

  private async findOwned(id: Types.ObjectId, userId: string) {
    const post = await this.postModel.findById(id);
    if (!post) throw new NotFoundException('Post not found');
    if (String(post.authorId) !== String(userId)) {
      throw new ForbiddenException('You can only change your own posts');
    }
    return post;
  }

  private async runList(
    filter: Record<string, any>,
    sort: Record<string, 1 | -1>,
    page: number,
    pageSize: number,
  ) {
    const [items, total] = await Promise.all([
      this.postModel
        .find(filter)
        .populate('authorId', 'fullName')
        .sort(sort)
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.postModel.countDocuments(filter),
    ]);
    return paginate(
      items.map((p) => this.toDto(p)),
      total,
      page,
      pageSize,
    );
  }

  private async output(id: Types.ObjectId) {
    const post = await this.postModel
      .findById(id)
      .populate('authorId', 'fullName')
      .lean();
    return this.toDto(post);
  }

  private toDto(post: any) {
    const { authorId, ...rest } = post;
    return {
      ...rest,
      author: {
        id: authorId?._id ?? authorId,
        fullName: authorId?.fullName ?? null,
      },
    };
  }

  // lowercase, trimmed, no duplicates
  private normalizeTags(tags?: string[]): string[] {
    return [
      ...new Set(
        (tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
      ),
    ];
  }
}
