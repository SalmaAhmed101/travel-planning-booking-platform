import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PostStatus } from '../common/enums';
import { PostLike, PostLikeDocument } from './schemas/post-like.schema';
import { Post, PostDocument } from './schemas/post.schema';

@Injectable()
export class LikesService {
  constructor(
    @InjectModel(PostLike.name)
    private readonly likeModel: Model<PostLikeDocument>,
    @InjectModel(Post.name) private readonly postModel: Model<PostDocument>,
  ) {}

  // BLG-06: did I like this post? + the current count
  async status(postId: Types.ObjectId, userId: string) {
    const [liked, post] = await Promise.all([
      this.likeModel.exists({
        postId,
        userId: new Types.ObjectId(userId),
      }),
      this.postModel.findById(postId).select('likeCount').lean(),
    ]);
    if (!post) throw new NotFoundException('Post not found');
    return { liked: !!liked, likeCount: post.likeCount ?? 0 };
  }

  // BLG-06: like once
  async like(postId: Types.ObjectId, userId: string) {
    const post = await this.postModel.findOne({
      _id: postId,
      status: PostStatus.PUBLISHED,
      isHidden: false,
    });
    if (!post) throw new NotFoundException('Post not found');

    try {
      await this.likeModel.create({
        postId,
        userId: new Types.ObjectId(userId),
      });
    } catch (e: any) {
      if (e?.code === 11000) {
        throw new ConflictException('You already liked this post');
      }
      throw e;
    }
    const updated = await this.postModel.findByIdAndUpdate(
      postId,
      { $inc: { likeCount: 1 } },
      { new: true },
    );
    return { liked: true, likeCount: updated?.likeCount ?? 0 };
  }

  // BLG-06: unlike
  async unlike(postId: Types.ObjectId, userId: string) {
    const res = await this.likeModel.deleteOne({
      postId,
      userId: new Types.ObjectId(userId),
    });
    if (res.deletedCount === 0) {
      throw new NotFoundException('You have not liked this post');
    }
    await this.postModel.updateOne(
      { _id: postId, likeCount: { $gt: 0 } },
      { $inc: { likeCount: -1 } },
    );
    const post = await this.postModel.findById(postId).lean();
    return { liked: false, likeCount: post?.likeCount ?? 0 };
  }
}