import { SetMetadata } from '@nestjs/common';

export const MODERATOR_OF_KEY = 'moderatorOf';
export const ModeratorOf = (providerType: 'airline' | 'hotel') => SetMetadata(MODERATOR_OF_KEY, providerType);