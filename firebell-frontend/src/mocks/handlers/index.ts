import { http } from 'msw';
import { problemResponse, notFound } from '../http';
import { adminHandlers } from './admin';
import { authHandlers } from './auth';
import { commsHandlers } from './comms';
import { incidentHandlers } from './incidents';
import { onCallHandlers } from './oncall';
import { orgHandlers } from './orgs';
import { serviceHandlers } from './services';

export const handlers = [
  ...authHandlers,
  ...orgHandlers,
  ...serviceHandlers,
  ...incidentHandlers,
  ...onCallHandlers,
  ...commsHandlers,
  ...adminHandlers,
  // Anything else under /v1 is a 404 in contract shape, never a passthrough.
  http.all('/v1/*', () => problemResponse(notFound())),
];
