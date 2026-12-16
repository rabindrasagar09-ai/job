import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ApiErrorCode } from '@job-portal/shared';
import { AppException } from '../common/errors/app.exception';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly signedUrlTtlSeconds: number;

  constructor(private readonly config: ConfigService) {
    const endpoint = this.config.get<string>('S3_ENDPOINT');
    const region = this.config.get<string>('S3_REGION', 'ap-south-1');
    const forcePathStyle =
      this.config.get<string>('S3_FORCE_PATH_STYLE', 'true') === 'true';

    this.bucket = this.config.get<string>(
      'S3_BUCKET_PRIVATE',
      'job-portal-private',
    );
    this.signedUrlTtlSeconds = Number(
      this.config.get<string>('SIGNED_URL_TTL_SECONDS', '300'),
    );

    this.client = new S3Client({
      region,
      ...(endpoint ? { endpoint } : {}),
      forcePathStyle,
      credentials: {
        accessKeyId: this.config.get<string>('S3_ACCESS_KEY_ID', 'minioadmin'),
        secretAccessKey: this.config.get<string>(
          'S3_SECRET_ACCESS_KEY',
          'minioadmin123',
        ),
      },
    });
  }

  async createPresignedUploadUrl(params: {
    objectKey: string;
    contentType: string;
    maxSizeBytes: number;
  }): Promise<{ uploadUrl: string; expiresInSeconds: number }> {
    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.objectKey,
      ContentType: params.contentType,
    });
    const uploadUrl = await getSignedUrl(this.client, cmd, {
      expiresIn: this.signedUrlTtlSeconds,
    });
    return { uploadUrl, expiresInSeconds: this.signedUrlTtlSeconds };
  }

  async createPresignedDownloadUrl(params: {
    objectKey: string;
    downloadFilename?: string;
  }): Promise<{ downloadUrl: string; expiresInSeconds: number }> {
    const cmd = new GetObjectCommand({
      Bucket: this.bucket,
      Key: params.objectKey,
      ...(params.downloadFilename
        ? {
            ResponseContentDisposition: `attachment; filename="${params.downloadFilename.replace(/"/g, '')}"`,
          }
        : {}),
    });
    const downloadUrl = await getSignedUrl(this.client, cmd, {
      expiresIn: this.signedUrlTtlSeconds,
    });
    return { downloadUrl, expiresInSeconds: this.signedUrlTtlSeconds };
  }

  async headObject(objectKey: string): Promise<{
    contentLength: number;
    contentType?: string;
    eTag?: string;
  }> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
        }),
      );
      return {
        contentLength: res.ContentLength ?? 0,
        contentType: res.ContentType,
        eTag: res.ETag,
      };
    } catch (err) {
      this.logger.warn(`headObject failed for key=${objectKey}`);
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Uploaded object not found in private storage.',
      );
    }
  }

  async readMagicBytes(objectKey: string, bytes = 16): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
        Range: `bytes=0-${bytes - 1}`,
      }),
    );
    const chunks: Uint8Array[] = [];
    if (res.Body && Symbol.asyncIterator in res.Body) {
      for await (const chunk of res.Body as AsyncIterable<Uint8Array>) {
        chunks.push(chunk);
      }
    }
    return Buffer.concat(chunks);
  }

  async moveObject(sourceKey: string, destKey: string): Promise<void> {
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        CopySource: `${this.bucket}/${sourceKey}`,
        Key: destKey,
      }),
    );
    await this.deleteObject(sourceKey);
  }

  async deleteObject(objectKey: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
      }),
    );
  }

  /**
   * Validates magic bytes against allowed file signatures (PDF, PNG, JPEG, WEBP, DOC, DOCX).
   */
  verifyFileSignature(magic: Buffer, mime: string): boolean {
    if (magic.length < 4) return false;
    if (mime === 'application/pdf') {
      return magic.subarray(0, 4).toString('ascii') === '%PDF';
    }
    if (mime === 'image/png') {
      return (
        magic[0] === 0x89 &&
        magic[1] === 0x50 &&
        magic[2] === 0x4e &&
        magic[3] === 0x47
      );
    }
    if (mime === 'image/jpeg') {
      return magic[0] === 0xff && magic[1] === 0xd8 && magic[2] === 0xff;
    }
    if (mime === 'image/webp') {
      return (
        magic.subarray(0, 4).toString('ascii') === 'RIFF' &&
        magic.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    if (
      mime ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      // ZIP header PK\x03\x04
      return magic[0] === 0x50 && magic[1] === 0x4b;
    }
    if (mime === 'application/msword') {
      // OLE Compound File D0 CF 11 E0
      return (
        magic[0] === 0xd0 &&
        magic[1] === 0xcf &&
        magic[2] === 0x11 &&
        magic[3] === 0xe0
      );
    }
    return false;
  }
}
