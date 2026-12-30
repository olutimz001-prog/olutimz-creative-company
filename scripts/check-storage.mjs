// Checks the cloud storage settings in .env.local: npm run check-storage
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const names = ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"];
const missing = names.filter((n) => !process.env[n]);
if (missing.length) {
  console.error(`Still empty in .env.local: ${missing.join(", ")}`);
  process.exit(1);
}
const [endpoint, Bucket, accessKeyId, secretAccessKey] = names.map((n) => process.env[n]);
const Key = `connection-check-${Date.now()}.txt`;
try {
  const s3 = new S3Client({
    region: "auto", endpoint, forcePathStyle: true, maxAttempts: 2, credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
  });
  await s3.send(new PutObjectCommand({ Bucket, Key, Body: "ok" }));
  const file = await s3.send(new GetObjectCommand({ Bucket, Key }));
  if ((await file.Body.transformToString()) !== "ok") throw new Error("The file came back different.");
  await s3.send(new DeleteObjectCommand({ Bucket, Key }));
  console.log("Cloud storage works: saved, read and deleted a test file.");
} catch (err) {
  console.error(`Cloud storage check failed: ${err.name}: ${err.message}`);
  console.error("Check the endpoint, the bucket name, and that the token has Object Read & Write for this bucket.");
  process.exitCode = 1;
}