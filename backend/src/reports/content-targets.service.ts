import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PostStatus } from '../common/enums';
import { ItinerariesService } from '../itineraries/itineraries.service';
import { Comment, CommentDocument } from '../posts/schemas/comment.schema';
import { PostLike, PostLikeDocument } from '../posts/schemas/post-like.schema';
import { Post, PostDocument } from '../posts/schemas/post.schema';
import { Review, ReviewDocument } from '../reviews/schemas/review.schema';
import { ReviewsService } from '../reviews/reviews.service';

export type ContentType = 'post' | 'comment' | 'review' | 'itinerary';

// One place that knows how to find, hide and delete each kind of content.
@Injectable()
export class ContentTargetsService {
  constructor(
    @InjectModel(Post.name) private readonly postModel: Model<PostDocument>,
    @InjectModel(Comment.name)
    private readonly commentModel: Model<CommentDocument>,
    @InjectModel(PostLike.name)
    private readonly likeModel: Model<PostLikeDocument>,
    @InjectModel(Review.name)
    private readonly reviewModel: Model<ReviewDocument>,
    private readonly itinerariesService: ItinerariesService,
    private readonly reviewsService: ReviewsService,
  ) {}

  normalizeType(type: string): ContentType {
    const t = String(type).trim().toLowerCase();
    if (t === 'post' || t === 'comment' || t === 'review' || t === 'itinerary') {
      return t;
    }
    throw new BadRequestException(
      'Type must be post, comment, review or itinerary',
    );
  }

  async exists(type: ContentType, id: Types.ObjectId): Promise<boolean> {
    switch (type) {
      case 'post':
        return !!(await this.postModel.exists({
          _id: id,
          status: PostStatus.PUBLISHED,
        }));
      case 'comment':
        return !!(await this.commentModel.exists({ _id: id }));
      case 'review':
        return !!(await this.reviewModel.exists({ _id: id }));
      case 'itinerary':
        return this.itineraryExists(id);
    }
  }

  async setHidden(type: ContentType, id: Types.ObjectId, hidden: boolean) {
    switch (type) {
      case 'post': {
        const res = await this.postModel.updateOne(
          { _id: id },
          { $set: { isHidden: hidden } },
        );
        if (res.matchedCount === 0) throw this.notFound();
        return;
      }
      case 'comment': {
        const comment = await this.commentModel.findById(id);
        if (!comment) throw this.notFound();
        if (comment.isHidden !== hidden) {
          comment.isHidden = hidden;
          await comment.save();
          await this.postModel.updateOne(
            hidden
              ? { _id: comment.postId, commentCount: { $gt: 0 } }
              : { _id: comment.postId },
            { $inc: { commentCount: hidden ? -1 : 1 } },
          );
        }
        return;
      }
      case 'review': {
        const review = await this.reviewModel.findById(id);
        if (!review) throw this.notFound();
        review.isHidden = hidden;
        await review.save();
        await this.reviewsService.refreshHotelRating(review.hotelId);
        return;
      }
      case 'itinerary':
        return this.itineraryHide(id, hidden);
    }
  }

  async remove(type: ContentType, id: Types.ObjectId) {
    switch (type) {
      case 'post': {
        const post = await this.postModel.findById(id);
        if (!post) throw this.notFound();
        await post.deleteOne();
        await this.commentModel.deleteMany({ postId: id });
        await this.likeModel.deleteMany({ postId: id });
        return;
      }
      case 'comment': {
        const comment = await this.commentModel.findById(id);
        if (!comment) throw this.notFound();
        await comment.deleteOne();
        if (!comment.isHidden) {
          await this.postModel.updateOne(
            { _id: comment.postId, commentCount: { $gt: 0 } },
            { $inc: { commentCount: -1 } },
          );
        }
        return;
      }
      case 'review': {
        const review = await this.reviewModel.findById(id);
        if (!review) throw this.notFound();
        await review.deleteOne();
        await this.reviewsService.refreshHotelRating(review.hotelId);
        return;
      }
      case 'itinerary':
        return this.itineraryRemove(id);
    }
  }

  // ---- ADAPT HERE: the 3 itinerary calls (see Step 2 of the guide) ----

 private async itineraryExists(id: Types.ObjectId): Promise<boolean> {
  const result = await this.itinerariesService.getPublic(String(id));
  return !!result;
}

  private async itineraryHide(id: Types.ObjectId, hidden: boolean) {
  await this.itinerariesService.setHidden(String(id), hidden);
}

  private async itineraryRemove(id: Types.ObjectId) {
    await this.itinerariesService.remove(id);
  }

  private notFound() {
    return new NotFoundException('Content not found');
  }
}