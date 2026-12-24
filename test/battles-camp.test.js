import test from 'node:test'
import { battles } from './battle.js'

test('10-minute battles, camp: capacity, fences, map edge, stuck characters, closed gates', () => battles([11, 13, 15], false))
