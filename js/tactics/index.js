// @ts-check
import driftingButton from './driftingButton.js';
import labelSwap from './labelSwap.js';
import confirmationSpiral from './confirmationSpiral.js';
import liarLoader from './liarLoader.js';
import vagueError from './vagueError.js';
import shrinkingText from './shrinkingText.js';
import amnesiaForm from './amnesiaForm.js';
import fakeDisabled from './fakeDisabled.js';

export const TACTICS = [driftingButton, labelSwap, confirmationSpiral, liarLoader, vagueError, shrinkingText, amnesiaForm, fakeDisabled];
export const TACTICS_BY_ID = Object.fromEntries(TACTICS.map((t) => [t.id, t]));
