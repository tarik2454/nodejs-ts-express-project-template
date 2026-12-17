type ValidationIssue = {
  path: string;
  message: string;
};

export default class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly issues?: ValidationIssue[],
  ) {
    super(message);
    this.name = 'HttpError';
  }
}
