import { v2 as cloudinary } from 'cloudinary';

function isRealEnvValue(val) {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  const upper = trimmed.toUpperCase();
  return (
    !upper.startsWith('MY_') &&
    !upper.startsWith('YOUR_') &&
    !upper.includes('PLACEHOLDER') &&
    !upper.includes('EXAMPLE')
  );
}

export function isCloudinaryConfigured() {
  return Boolean(
    isRealEnvValue(process.env.CLOUDINARY_CLOUD_NAME) &&
      isRealEnvValue(process.env.CLOUDINARY_API_KEY) &&
      isRealEnvValue(process.env.CLOUDINARY_API_SECRET)
  );
}

let configured = false;
function ensureCloudinaryConfig() {
  if (!configured && isCloudinaryConfigured()) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME.trim(),
      api_key: process.env.CLOUDINARY_API_KEY.trim(),
      api_secret: process.env.CLOUDINARY_API_SECRET.trim(),
    });
    configured = true;
  }
}

export async function uploadBufferToCloudinary(
  buffer,
  originalName,
  folder = 'sahulat/provider-docs'
) {
  if (!isCloudinaryConfigured()) {
    return null;
  }
  ensureCloudinaryConfig();

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'auto',
        public_id: `${Date.now()}-${originalName.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
      },
      (error, result) => {
        if (error) return reject(error);
        return resolve(result);
      }
    );
    uploadStream.end(buffer);
  });
}

export default cloudinary;
