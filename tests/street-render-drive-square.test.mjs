import test from 'node:test';
import { round, thereAndBack } from './helpers/drive.mjs';

test('somebody rides round the square and back, and all of its small things are there in time', () => thereAndBack('day', null, round, 400, 400));
