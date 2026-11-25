/** De onde o usuário abriu uma playlist (`location.state`): o botão de voltar da playlist lê isto. */
export type OrigemPlaylist = { de: 'playlists' | 'inicio' }

export const DE_PLAYLISTS: OrigemPlaylist = { de: 'playlists' }
export const DE_INICIO: OrigemPlaylist = { de: 'inicio' }
