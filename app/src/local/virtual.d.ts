declare module 'virtual:pglite-ativos' {
  export const wasm: string
  export const dados: string
  export const initdb: string
}
declare module 'modo-local:servidor' {
  export { fetchLocal } from './servidorLocal'
}
declare module 'modo-local:aviso' {
  export { default } from './AvisoModoLocal'
}
