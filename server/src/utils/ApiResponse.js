export class ApiResponse {
  constructor(message = "Success", data = null, meta = null) {
    this.success = true;
    this.message = message;
    this.data = data;
    this.meta = meta;
  }

  static send(res, statusCode, message, data = null, meta = null) {
    return res.status(statusCode).json(new ApiResponse(message, data, meta));
  }
}
