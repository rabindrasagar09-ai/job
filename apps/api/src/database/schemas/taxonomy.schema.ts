import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

@Schema({ collection: 'categories', timestamps: true })
export class Category {
  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  @Prop({ required: true, trim: true, lowercase: true })
  slug: string;

  @Prop({ type: String, trim: true, maxlength: 500, default: null })
  description?: string | null;

  @Prop({ type: Types.ObjectId, ref: 'Category', default: null })
  parentId?: Types.ObjectId | null;

  @Prop({ default: true })
  active: boolean;
}

export type CategoryDocument = HydratedDocument<Category>;
export const CategorySchema = SchemaFactory.createForClass(Category);
CategorySchema.index({ slug: 1 }, { unique: true });
CategorySchema.index({ active: 1, name: 1 });

@Schema({ collection: 'industries', timestamps: true })
export class Industry {
  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  @Prop({ required: true, trim: true, lowercase: true })
  slug: string;

  @Prop({ type: String, trim: true, maxlength: 500, default: null })
  description?: string | null;

  @Prop({ default: true })
  active: boolean;
}

export type IndustryDocument = HydratedDocument<Industry>;
export const IndustrySchema = SchemaFactory.createForClass(Industry);
IndustrySchema.index({ slug: 1 }, { unique: true });
IndustrySchema.index({ active: 1, name: 1 });

@Schema({ collection: 'skills', timestamps: true })
export class Skill {
  @Prop({ required: true, trim: true, maxlength: 100 })
  name: string;

  @Prop({ required: true, trim: true, lowercase: true })
  nameNormalized: string;

  @Prop({ required: true, trim: true, lowercase: true })
  slug: string;

  @Prop({ type: String, trim: true, default: null })
  category?: string | null;

  @Prop({ default: true })
  active: boolean;
}

export type SkillDocument = HydratedDocument<Skill>;
export const SkillSchema = SchemaFactory.createForClass(Skill);
SkillSchema.index({ slug: 1 }, { unique: true });
SkillSchema.index({ nameNormalized: 1 }, { unique: true });
SkillSchema.index({ active: 1, nameNormalized: 1 });
