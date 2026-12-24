import pkg from '../../package.json';

export const APP_VERSION: string = pkg.version || '8.0.3';
export const APP_VERSION_TAG: string = `v${APP_VERSION}`;
export const APP_EDITION_LABEL: string = `${APP_VERSION_TAG} Super Edition`;
