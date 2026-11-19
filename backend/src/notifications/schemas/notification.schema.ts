import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type NotificationDocument = Notification & Document;

@Schema({ timestamps: true })
export class Notification {
  // the user who receives the notification
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  // free string so every module can send its own types (see NotificationType enum)
  @Prop({ type: String, required: true, trim: true })
  type: string;

  // short human-readable text the frontend can show directly
  @Prop({ type: String, required: true })
  message: string;

  // extra data (e.g. bookingId, flightId) sent by the calling module
  @Prop({ type: Object, default: {} })
  payload: Record<string, any>;

  @Prop({ type: Boolean, default: false })
  isRead: boolean;

  @Prop({ type: Date, default: null })
  readAt: Date | null;

  // set by { timestamps: true }
  createdAt?: Date;
  updatedAt?: Date;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
