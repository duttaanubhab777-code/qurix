import { vi } from "vitest";
import { cloudinary } from "../../src/config/cloudinary.js";

/**
 * Spies on Cloudinary uploader methods so tests never make network calls.
 */
export const mockCloudinary = () => {
  const destroySpy = vi
    .spyOn(cloudinary.uploader, "destroy")
    .mockResolvedValue({ result: "ok" });

  const uploadStreamSpy = vi
    .spyOn(cloudinary.uploader, "upload_stream")
    .mockImplementation((options, callback) => {
      const folder = options?.folder || "qurix/question-assets";
      const publicId = `${folder}/mock_${Date.now()}`;
      return {
        end: () => {
          callback(null, {
            public_id: publicId,
            secure_url: `https://res.cloudinary.com/demo/image/upload/${publicId}.png`,
            width: 400,
            height: 300,
            format: "png",
            bytes: 1234,
          });
        },
      };
    });

  return {
    destroySpy,
    uploadStreamSpy,
    restore: () => {
      destroySpy.mockRestore();
      uploadStreamSpy.mockRestore();
    },
  };
};
