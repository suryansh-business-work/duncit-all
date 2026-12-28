// Sounds the @duncit packages this one renders import (the bundler of the host app serves them).
declare module '*.mp3' {
  const url: string;
  export default url;
}
