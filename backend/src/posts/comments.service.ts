import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PostStatus } from '../common/enums';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { paginate } from '../common/utils/paginate.util';
import { CommentDto } from './dto/comment.dto';
import { Comment, CommentDocument } from './schemas/comment.schema';
import { Post, PostDocument } from './schemas/post.schema';

@Injectable()
export class CommentsService {
  constructor(
    @InjectModel(Comment.name)
    private readonly commentModel: Model<CommentDocument>,
    @InjectModel(Post.name) private readonly postModel: Model<PostDocument>,
  ) {}

  // BLG-05
  async create(postId: Types.ObjectId, userId: string, dto: CommentDto) {
    await this.findPublicPost(postId);
    const comment = await this.commentModel.create({
      postId,
      authorId: new Types.ObjectId(userId),
      content: dto.content,
    });
    await this.postModel.updateOne(
      { _id: postId },
      { $inc: { commentCount: 1 } },
    );
    return comment;
  }

  // list comments of a public post (needed so comments can be seen)
  async listForPost(postId: Types.ObjectId, query: PaginationQueryDto) {
    await this.findPublicPost(postId);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const filter: Record<string, any> = { postId, isHidden: false };
    const [items, total] = await Promise.all([
      this.commentModel
        .find(filter)
        .populate('authorId', 'fullName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.commentModel.countDocuments(filter),
    ]);
    const mapped = items.map((c: any) => {
      const { authorId, ...rest } = c;
      return {
        ...rest,
        author: {
          id: authorId?._id ?? authorId,
          fullName: authorId?.fullName ?? null,
        },
      };
    });
    return paginate(mapped, total, page, pageSize);
  }

  // BLG-07
  async update(id: Types.ObjectId, userId: string, dto: CommentDto) {
    const comment = await this.findOwned(id, userId);
    comment.content = dto.content;
    return comment.save();
  }

  // BLG-07
  async remove(id: Types.ObjectId, userId: string) {
    const comment = await this.findOwned(id, userId);
    await comment.deleteOne();
    await this.postModel.updateOne(
      { _id: comment.postId, commentCount: { $gt: 0 } },
      { $inc: { commentCount: -1 } },
    );
    return { message: 'Comment deleted' };
  }

  // ---- helpers ----

  private async findPublicPost(postId: Types.ObjectId) {
    const post = await this.postModel.findOne({
      _id: postId,
      status: PostStatus.PUBLISHED,
      isHidden: false,
    });
    if (!post) throw new NotFoundException('Post not found');
    return post;
  }

  private async findOwned(id: Types.ObjectId, userId: string) {
    const comment = await this.commentModel.findById(id);
    if (!comment) throw new NotFoundException('Comment not found');
    if (String(comment.authorId) !== String(userId)) {
      throw new ForbiddenException('You can only change your own comments');
    }
    return comment;
  }
}
