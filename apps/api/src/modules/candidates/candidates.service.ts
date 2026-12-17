import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  ApiErrorCode,
  CandidateEducationDto,
  CandidateExperienceDto,
  CandidateProfileDto,
  CandidateSkillDto,
  ResumeScanStatus,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import {
  CandidateEducation,
  CandidateEducationDocument,
  CandidateExperience,
  CandidateExperienceDocument,
  CandidateProfile,
  CandidateProfileDocument,
  CandidateSkill,
  CandidateSkillDocument,
  Resume,
  ResumeDocument,
} from '../../database/schemas/candidate.schema';
import { Skill, SkillDocument } from '../../database/schemas/taxonomy.schema';
import { User, UserDocument } from '../../database/schemas/user.schema';
import {
  AddCandidateSkillDto,
  UpdateCandidateProfileDto,
  UpsertEducationDto,
  UpsertExperienceDto,
} from './candidates.dto';

@Injectable()
export class CandidatesService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(CandidateProfile.name)
    private readonly profileModel: Model<CandidateProfileDocument>,
    @InjectModel(CandidateEducation.name)
    private readonly educationModel: Model<CandidateEducationDocument>,
    @InjectModel(CandidateExperience.name)
    private readonly experienceModel: Model<CandidateExperienceDocument>,
    @InjectModel(CandidateSkill.name)
    private readonly candidateSkillModel: Model<CandidateSkillDocument>,
    @InjectModel(Skill.name) private readonly skillModel: Model<SkillDocument>,
    @InjectModel(Resume.name) private readonly resumeModel: Model<ResumeDocument>,
  ) {}

  async getProfile(userId: string): Promise<CandidateProfileDto> {
    const uid = new Types.ObjectId(userId);
    const [user, existingProfile] = await Promise.all([
      this.userModel.findById(uid).lean(),
      this.profileModel.findOne({ userId: uid }),
    ]);
    if (!user) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Candidate not found.');
    }

    const profile =
      existingProfile ??
      (await this.profileModel.create({ userId: uid, location: {} }));

    const [eduCount, expCount, skillCount, cleanResumeCount] = await Promise.all([
      this.educationModel.countDocuments({ candidateId: uid }),
      this.experienceModel.countDocuments({ candidateId: uid }),
      this.candidateSkillModel.countDocuments({ candidateId: uid }),
      this.resumeModel.countDocuments({
        candidateId: uid,
        deletedAt: null,
        scanStatus: ResumeScanStatus.CLEAN,
      }),
    ]);

    const flags = {
      hasHeadline: Boolean(profile.headline),
      hasSummary: Boolean(profile.summary),
      hasLocation: Boolean(profile.location?.city),
      hasPhoneVerified: user.phoneVerified,
      hasEdu: eduCount > 0,
      hasExp: expCount > 0,
      hasSkill: skillCount > 0,
      hasResume: cleanResumeCount > 0,
    };
    const completenessScore = this.computeCompleteness(flags);
    const completenessChecklist = [
      {
        key: 'headline',
        label: 'Add profile headline',
        completed: flags.hasHeadline,
        href: '/candidate/profile',
      },
      {
        key: 'summary',
        label: 'Write career summary',
        completed: flags.hasSummary,
        href: '/candidate/profile',
      },
      {
        key: 'location',
        label: 'Set current city',
        completed: flags.hasLocation,
        href: '/candidate/profile',
      },
      {
        key: 'phone',
        label: 'Verify mobile phone',
        completed: flags.hasPhoneVerified,
        href: '/candidate/profile',
      },
      {
        key: 'education',
        label: 'Add education history',
        completed: flags.hasEdu,
        href: '/candidate/profile',
      },
      {
        key: 'experience',
        label: 'Add work experience',
        completed: flags.hasExp,
        href: '/candidate/profile',
      },
      {
        key: 'skills',
        label: 'Add at least 1 skill',
        completed: flags.hasSkill,
        href: '/candidate/profile',
      },
      {
        key: 'resume',
        label: 'Upload & verify a clean resume',
        completed: flags.hasResume,
        href: '/candidate/resume',
      },
    ];

    return {
      id: profile._id.toString(),
      userId: user._id.toString(),
      fullName: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      phone: user.phone ?? null,
      phoneVerified: user.phoneVerified,
      headline: profile.headline ?? null,
      summary: profile.summary ?? null,
      location: profile.location ?? null,
      preferredRoles: profile.preferredRoles ?? [],
      preferredLocations: profile.preferredLocations ?? [],
      expectedSalaryMinor: profile.expectedSalaryMinor ?? null,
      expectedSalaryCurrency: profile.expectedSalaryCurrency ?? 'INR',
      noticePeriodDays: profile.noticePeriodDays ?? null,
      isProfilePublic: profile.isProfilePublic,
      showContactBeforeApply: profile.showContactBeforeApply,
      completenessScore,
      completenessChecklist,
    };
  }

  async updateProfile(
    userId: string,
    dto: UpdateCandidateProfileDto,
  ): Promise<CandidateProfileDto> {
    const uid = new Types.ObjectId(userId);
    if (dto.fullName !== undefined) {
      await this.userModel.updateOne(
        { _id: uid },
        { $set: { name: dto.fullName.trim() } },
      );
    }

    const update: Record<string, unknown> = {};
    if (dto.headline !== undefined) update.headline = dto.headline?.trim() ?? null;
    if (dto.summary !== undefined) update.summary = dto.summary?.trim() ?? null;
    if (dto.location !== undefined) update.location = dto.location;
    if (dto.preferredRoles !== undefined) update.preferredRoles = dto.preferredRoles;
    if (dto.preferredLocations !== undefined)
      update.preferredLocations = dto.preferredLocations;
    if (dto.expectedSalaryMinor !== undefined)
      update.expectedSalaryMinor = dto.expectedSalaryMinor;
    if (dto.expectedSalaryCurrency !== undefined)
      update.expectedSalaryCurrency = dto.expectedSalaryCurrency;
    if (dto.noticePeriodDays !== undefined)
      update.noticePeriodDays = dto.noticePeriodDays;
    if (dto.isProfilePublic !== undefined)
      update.isProfilePublic = dto.isProfilePublic;
    if (dto.showContactBeforeApply !== undefined)
      update.showContactBeforeApply = dto.showContactBeforeApply;

    await this.profileModel.findOneAndUpdate(
      { userId: uid },
      { $set: update },
      { upsert: true, new: true },
    );

    return this.getProfile(userId);
  }

  // Education CRUD
  async listEducation(userId: string): Promise<CandidateEducationDto[]> {
    const rows = await this.educationModel
      .find({ candidateId: new Types.ObjectId(userId) })
      .sort({ startDate: -1 })
      .lean();
    return rows.map((r) => ({
      id: r._id.toString(),
      institution: r.institution,
      qualification: r.qualification,
      fieldOfStudy: r.fieldOfStudy ?? null,
      startDate: r.startDate.toISOString(),
      endDate: r.endDate ? r.endDate.toISOString() : null,
      isCurrent: r.isCurrent,
      grade: r.grade ?? null,
    }));
  }

  async addEducation(
    userId: string,
    dto: UpsertEducationDto,
  ): Promise<CandidateEducationDto> {
    const doc = await this.educationModel.create({
      candidateId: new Types.ObjectId(userId),
      institution: dto.institution.trim(),
      qualification: dto.qualification.trim(),
      fieldOfStudy: dto.fieldOfStudy?.trim() ?? null,
      startDate: new Date(dto.startDate),
      endDate: dto.endDate ? new Date(dto.endDate) : null,
      isCurrent: Boolean(dto.isCurrent),
      grade: dto.grade?.trim() ?? null,
    });
    return {
      id: doc._id.toString(),
      institution: doc.institution,
      qualification: doc.qualification,
      fieldOfStudy: doc.fieldOfStudy ?? null,
      startDate: doc.startDate.toISOString(),
      endDate: doc.endDate ? doc.endDate.toISOString() : null,
      isCurrent: doc.isCurrent,
      grade: doc.grade ?? null,
    };
  }

  async deleteEducation(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Education record not found.');
    }
    const res = await this.educationModel.deleteOne({
      _id: new Types.ObjectId(id),
      candidateId: new Types.ObjectId(userId),
    });
    if (res.deletedCount === 0) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Education record not found.');
    }
    return { deleted: true };
  }

  // Experience CRUD
  async listExperience(userId: string): Promise<CandidateExperienceDto[]> {
    const rows = await this.experienceModel
      .find({ candidateId: new Types.ObjectId(userId) })
      .sort({ startDate: -1 })
      .lean();
    return rows.map((r) => ({
      id: r._id.toString(),
      employer: r.employer,
      designation: r.designation,
      location: r.location ?? null,
      startDate: r.startDate.toISOString(),
      endDate: r.endDate ? r.endDate.toISOString() : null,
      isCurrent: r.isCurrent,
      summary: r.summary ?? null,
    }));
  }

  async addExperience(
    userId: string,
    dto: UpsertExperienceDto,
  ): Promise<CandidateExperienceDto> {
    const doc = await this.experienceModel.create({
      candidateId: new Types.ObjectId(userId),
      employer: dto.employer.trim(),
      designation: dto.designation.trim(),
      location: dto.location?.trim() ?? null,
      startDate: new Date(dto.startDate),
      endDate: dto.endDate ? new Date(dto.endDate) : null,
      isCurrent: Boolean(dto.isCurrent),
      summary: dto.summary?.trim() ?? null,
    });
    return {
      id: doc._id.toString(),
      employer: doc.employer,
      designation: doc.designation,
      location: doc.location ?? null,
      startDate: doc.startDate.toISOString(),
      endDate: doc.endDate ? doc.endDate.toISOString() : null,
      isCurrent: doc.isCurrent,
      summary: doc.summary ?? null,
    };
  }

  async deleteExperience(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Experience record not found.');
    }
    const res = await this.experienceModel.deleteOne({
      _id: new Types.ObjectId(id),
      candidateId: new Types.ObjectId(userId),
    });
    if (res.deletedCount === 0) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Experience record not found.');
    }
    return { deleted: true };
  }

  // Skills CRUD
  async listSkills(userId: string): Promise<CandidateSkillDto[]> {
    const rows = await this.candidateSkillModel
      .find({ candidateId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean();
    return rows.map((r) => ({
      id: r._id.toString(),
      skillId: r.skillId.toString(),
      skillName: r.skillName,
      proficiency: r.proficiency,
      years: r.years ?? null,
    }));
  }

  async addSkill(
    userId: string,
    dto: AddCandidateSkillDto,
  ): Promise<CandidateSkillDto> {
    const skill = await this.skillModel
      .findOne({ _id: new Types.ObjectId(dto.skillId), active: true })
      .lean();
    if (!skill) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Selected skill does not exist or is inactive.',
      );
    }

    const doc = await this.candidateSkillModel.findOneAndUpdate(
      {
        candidateId: new Types.ObjectId(userId),
        skillId: skill._id,
      },
      {
        $set: {
          skillName: skill.name,
          proficiency: dto.proficiency,
          years: dto.years ?? null,
        },
      },
      { upsert: true, new: true },
    );

    return {
      id: doc._id.toString(),
      skillId: doc.skillId.toString(),
      skillName: doc.skillName,
      proficiency: doc.proficiency,
      years: doc.years ?? null,
    };
  }

  async deleteSkill(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Skill record not found.');
    }
    const res = await this.candidateSkillModel.deleteOne({
      _id: new Types.ObjectId(id),
      candidateId: new Types.ObjectId(userId),
    });
    if (res.deletedCount === 0) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Skill record not found.');
    }
    return { deleted: true };
  }

  private computeCompleteness(flags: {
    hasHeadline: boolean;
    hasSummary: boolean;
    hasLocation: boolean;
    hasPhoneVerified: boolean;
    hasEdu: boolean;
    hasExp: boolean;
    hasSkill: boolean;
    hasResume: boolean;
  }): number {
    const checks = Object.values(flags);
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
  }
}
