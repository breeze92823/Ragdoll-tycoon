import test from 'node:test'
import { battles } from './battle.js'

test('10-minute battles, fortress: capacity, fences, map edge, stuck characters, closed gates', () => battles([12, 14, 16], true))
