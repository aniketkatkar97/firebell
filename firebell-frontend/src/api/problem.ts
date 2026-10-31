export type FieldError = { path: string[]; message: string };

export type Problem = {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  requestId?: string;
  errors?: FieldError[];
};

/** Thrown by the API client for every non-2xx response. */
export class ProblemError extends Error {
  readonly problem: Problem;
  readonly retryAfter: number | null;

  constructor(problem: Problem, retryAfter: number | null = null) {
    super(problem.detail ?? problem.title);
    this.name = 'ProblemError';
    this.problem = problem;
    this.retryAfter = retryAfter;
  }

  get status() {
    return this.problem.status;
  }
  get type() {
    return this.problem.type;
  }
}

export function isProblem(error: unknown, type?: string): error is ProblemError {
  return error instanceof ProblemError && (type === undefined || error.type === type);
}

/** A display problem for anything thrown, including network failures. */
export function toProblem(error: unknown): Problem {
  if (error instanceof ProblemError) return error.problem;
  return {
    type: 'unexpected',
    title: 'Something went wrong',
    status: 0,
    detail: error instanceof Error ? error.message : 'Check your connection and try again.',
  };
}
