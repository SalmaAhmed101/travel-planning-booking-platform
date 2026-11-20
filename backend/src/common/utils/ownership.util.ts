import { NotFoundException } from '@nestjs/common';

export function assertOwner(resourceUserId: string | object, currentUserId: string): void {
  if (resourceUserId.toString() !== currentUserId.toString()) {
    throw new NotFoundException('Resource not found'); // 404 for unauthorized private resource access
  }
}
