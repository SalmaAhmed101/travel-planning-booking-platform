import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsMongoId, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ReportTargetType } from '../../common/enums';

export class CreateReportDto {
  @ApiProperty({ enum: ReportTargetType })
  @IsEnum(ReportTargetType)
  targetType: ReportTargetType;

  @ApiProperty({ example: '6affa01535910700a027986b' })
  @IsMongoId()
  targetId: string;

  @ApiProperty({ example: 'Spam or misleading content' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}