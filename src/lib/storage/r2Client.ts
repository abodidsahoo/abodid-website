import { PutObjectCommand } from "@aws-sdk/client-s3";
import {
  buildR2PublicUrl,
  createR2Client,
  getR2Config,
  R2_CACHE_CONTROL,
} from "../media/r2";

export const R2_PUBLIC_BASE_URL = "https://assets.abodid.com";

export async function uploadToR2({
  key,
  buffer,
  contentType,
  cacheControl = R2_CACHE_CONTROL,
}: {
  key: string;
  buffer: Buffer;
  contentType: string;
  cacheControl?: string;
}) {
  const config = getR2Config();
  const s3Client = createR2Client(config);

  const command = new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    Body: buffer,
    ContentType: contentType,
    CacheControl: cacheControl,
  });

  await s3Client.send(command);
  const publicUrl = buildR2PublicUrl(config, key);
  return { key, publicUrl };
}
