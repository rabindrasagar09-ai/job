import { IsMongoId, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateCheckoutDto {
  @IsMongoId()
  planId: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  couponCode?: string;

  @IsString()
  @MaxLength(120)
  idempotencyKey: string;
}
