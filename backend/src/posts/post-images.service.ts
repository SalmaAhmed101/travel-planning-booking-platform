import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UploadsService } from '../uploads/uploads.service';
import { Post, PostDocument } from './schemas/post.schema';
import {
  MAX_IMAGES_PER_POST,
  removePostImageFile,
  savePostImage,
} from './utils/post-image-storage.util';

@Injectable()
export class PostImagesService {
  constructor(
    @InjectModel(Post.name) private readonly postModel: Model<PostDocument>,
    private readonly uploadsService: UploadsService,
  ) {}

  // BLG-10 / GEN-08: add an image to my own post
  async addImage(
    id: Types.ObjectId,
    userId: string,
    file: Express.Multer.File,
  ) {
    const post = await this.loadOwnedPost(id, userId);

    this.uploadsService.validateImage(file); // M1: JPG/PNG only, max 5 MB
    if ((post.images?.length ?? 0) >= MAX_IMAGES_PER_POST) {
      throw new BadRequestException(
        `A post can have at most ${MAX_IMAGES_PER_POST} images`,
      );
    }

    const saved = await savePostImage(file);

    // Only add the image if there is still a free slot. This keeps the limit
    // true even if two uploads arrive at the same moment.
    const filter: Record<string, any> = {
      _id: post._id,
      [`images.${MAX_IMAGES_PER_POST - 1}`]: { $exists: false },
    };
    const update: Record<string, any> = {
      $push: {
        images: {
          _id: new Types.ObjectId(),
          url: saved.url,
          filename: saved.filename,
        },
      },
    };
    const result = await this.postModel.updateOne(filter, update);

    if (result.matchedCount === 0) {
      await removePostImageFile(saved.filename); // do not leave an orphan file
      throw new BadRequestException(
        `A post can have at most ${MAX_IMAGES_PER_POST} images`,
      );
    }
    return this.imagesOf(post._id);
  }

  // BLG-10: remove an image from my own post
  async removeImage(
    id: Types.ObjectId,
    imageId: Types.ObjectId,
    userId: string,
  ) {
    const post = await this.loadOwnedPost(id, userId);

    const image = (post.images ?? []).find(
      (i) => String(i._id) === String(imageId),
    );
    if (!image) throw new NotFoundException('Image not found on this post');

    await this.postModel.updateOne(
      { _id: post._id },
      { $pull: { images: { _id: imageId } } },
    );
    await removePostImageFile(image.filename);
    return this.imagesOf(post._id);
  }

  // ---- helpers ----

  private async loadOwnedPost(id: Types.ObjectId, userId: string) {
    const post = await this.postModel.findById(id).lean();
    if (!post) throw new NotFoundException('Post not found');
    if (String(post.authorId) !== String(userId)) {
      throw new ForbiddenException('You can only change your own posts');
    }
    return post;
  }

  private async imagesOf(id: Types.ObjectId) {
    const post = await this.postModel.findById(id).select('images').lean();
    return { postId: id, images: post?.images ?? [] };
  }
}