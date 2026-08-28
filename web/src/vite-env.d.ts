/// <reference types="vite/client" />

interface ImagetoolsImg {
  src: string
  srcset: string
}

declare module "*&as=img" {
  const value: ImagetoolsImg
  export default value
}

declare module "*?as=img" {
  const value: ImagetoolsImg
  export default value
}
