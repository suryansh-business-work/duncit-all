import type { ComponentType } from 'react';
import type { Control } from 'react-hook-form';
import { z } from 'zod';

import type { AddCameraValues } from './cameraCopy';
import type { CameraSignIn } from './lanCameraDiscovery.types';
import type { CameraDetail } from './useCameras';

/**
 * A network camera's username and password as typed in the add form. They
 * live in the form and in the secure store of the phone they were typed on
 * (Venue Studio) — never in a GraphQL variable: toVenueCameraInput builds the
 * camera's input from its address fields only.
 */
export type CameraSignInValues = CameraSignIn;

export const CAMERA_SIGN_IN_DEFAULTS: Readonly<CameraSignInValues> = { username: '', password: '' };

/** The add form's sign-in part: plain text, both optional (many cameras on a LAN sign nobody in). */
export const cameraSignInSchema = z.object({ username: z.string(), password: z.string() });

/** The RTSP port a camera uses when the form leaves it empty (the port field's hint, and the server's default). */
export const DEFAULT_CAMERA_PORT = 554;

/** The port a typed or saved value means: its number, or 554 when it is empty. */
export const cameraPortOf = (port: string | number | null): number =>
  Number(port) || DEFAULT_CAMERA_PORT;

/** What forgetting a camera's sign-in needs: its kind and its address. */
export type CameraAddress = Pick<CameraDetail, 'kind' | 'network'>;

/**
 * The phone-side sign-in, one specifier (`@/venueSmart/cameras/cameraSignIn`)
 * that Venue Studio answers with its own (metro, jest and tsconfig agree):
 * the fields, keeping them when a camera is added, forgetting them when it is
 * removed. The Duncit app keeps nothing and says where they are typed.
 */
export type CameraSignInFieldsComponent = ComponentType<{ control: Control<AddCameraValues> }>;
/** Keeps a network camera's sign-in on this phone; false when the phone could not keep it. */
export type RememberCameraSignIn = (values: AddCameraValues) => Promise<boolean>;
/** Drops a removed camera's sign-in from this phone. Never fails the removal. */
export type ForgetCameraSignIn = (camera: CameraAddress) => Promise<void>;
