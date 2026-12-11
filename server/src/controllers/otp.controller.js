import { z } from "zod";
import { ApiResponse } from "../utils/ApiResponse.js";
import * as otpService from "../services/otp.service.js";

export const sendOtpSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    purpose: z.string().trim().max(40).optional().default("VERIFY_EMAIL"),
  }),
});

export const verifyOtpSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    otp: z.string().trim().min(4).max(10),
  }),
});

export const sendOtp = async (req, res) => {
  const data = await otpService.sendHostedOtp(req.validated.body);
  return ApiResponse.send(res, 200, "OTP sent successfully", data);
};

export const verifyOtp = async (req, res) => {
  const data = await otpService.verifyHostedOtp(req.validated.body);
  return ApiResponse.send(res, 200, "OTP verified successfully", data);
};
