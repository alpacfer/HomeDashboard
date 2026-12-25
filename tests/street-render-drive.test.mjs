import test from 'node:test';
import { route, thereAndBack } from './helpers/drive.mjs';

test('a camera drives to the Lidl and back by day, and all of the town is there in time', () => thereAndBack('day', null, route));
