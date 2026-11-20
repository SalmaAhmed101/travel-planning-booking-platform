import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UploadsModule } from '../uploads/uploads.module';
import { AuthorsController } from './authors.controller';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';
import { LikesController } from './likes.controller';
import { LikesService } from './likes.service';
import { PostImagesController } from './post-images.controller';
import { PostImagesService } from './post-images.service';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';
import { Comment, CommentSchema } from './schemas/comment.schema';
import { PostLike, PostLikeSchema } from './schemas/post-like.schema';
import { Post, PostSchema } from './schemas/post.schema';
import { TagsController } from './tags.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Post.name, schema: PostSchema },
      { name: Comment.name, schema: CommentSchema },
      { name: PostLike.name, schema: PostLikeSchema },
    ]),
    UploadsModule,
  ],
  controllers: [
    PostsController,
    CommentsController,
    LikesController,
    AuthorsController,
    TagsController,
    PostImagesController,
  ],
  providers: [
    PostsService,
    CommentsService,
    LikesService,
    PostImagesService,
  ],
  exports: [PostsService, CommentsService, LikesService, MongooseModule],
})
export class PostsModule {}