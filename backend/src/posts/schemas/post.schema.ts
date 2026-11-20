import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { PostStatus } from '../../common/enums';

export type PostDocument = Post & Document;

@Schema({ timestamps: true })
export class Post {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  authorId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: true, enum: PostStatus, default: PostStatus.DRAFT })
  status: PostStatus;

  // BLG-08: lowercase, unique, max 5
  @Prop({ type: [String], default: [] })
  tags: string[];

  // BLG-10 (added now so the schema doesn't change later)
   @Prop({
    type: [
      {
        url: { type: String, required: true },
        filename: { type: String, required: true },
      },
    ],
    default: [],
  })
  images: { _id?: Types.ObjectId; url: string; filename: string }[];

  // GEN-10: admin can hide a post
  @Prop({ type: Boolean, default: false })
  isHidden: boolean;

  // used for BLG-06 / BLG-09 ranking
  @Prop({ type: Number, default: 0 })
  likeCount: number;

  @Prop({ type: Number, default: 0 })
  commentCount: number;

  @Prop({ type: Date, default: null })
  publishedAt: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const PostSchema = SchemaFactory.createForClass(Post);
PostSchema.index({ status: 1, isHidden: 1, publishedAt: -1 });
PostSchema.index({ tags: 1 });
