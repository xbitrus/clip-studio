/** Enable media tools for authenticated, privately operated test deployments. */
export function hostedTestMediaEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.NODE_ENV === 'production' && env.CLIP_STUDIO_HOSTED_TEST === '1';
}
