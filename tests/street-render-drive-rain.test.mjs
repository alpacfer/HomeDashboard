import test from 'node:test';
import { route, thereAndBack } from './helpers/drive.mjs';

test('the same in heavy rain by night', () => thereAndBack('night', 'heavy-rain', route));
