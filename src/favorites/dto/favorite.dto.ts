import { IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class ToggleFavoriteDto {
  @IsString()
  @IsNotEmpty({ message: 'شناسه محصول الزامی است' })
  productId: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsInt()
  price?: number;

  @IsOptional()
  @IsInt()
  offPrice?: number;

  @IsOptional()
  @IsInt()
  discount?: number;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  foodGroup?: string;

  @IsOptional()
  @IsString()
  imageLink?: string;
}
