// Files the bundler handles itself: React Flow's stylesheet here, and the
// images and sounds of the @duncit packages this one renders.
declare module '*.css';
declare module '*.svg' {
  const url: string;
  export default url;
}
declare module '*.png' {
  const url: string;
  export default url;
}
declare module '*.mp3' {
  const url: string;
  export default url;
}
