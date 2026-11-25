import { BrowserRouter, Outlet, Route, Routes } from 'react-router'
import { AuthProvider } from './auth/AuthContext'
import RotaProtegida from './auth/RotaProtegida'
import { FavoritosProvider } from './favoritos/FavoritosContext'
import Layout from './components/Layout'
import { PlayerProvider } from './player/PlayerContext'
import Buscar from './pages/buscar/Buscar'
import Cadastrar from './pages/cadastrar/Cadastrar'
import Entrar from './pages/entrar/Entrar'
import Favoritos from './pages/favoritos/Favoritos'
import Inicio from './pages/inicio/Inicio'
import Painel from './pages/painel/Painel'
import Musica from './pages/musica/Musica'
import Playlist from './pages/playlist/Playlist'
import Playlists from './pages/playlists/Playlists'
import Publicar from './pages/publicar/Publicar'
import Tocando from './pages/tocando/Tocando'

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <FavoritosProvider>
        <PlayerProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/entrar" element={<Entrar />} />
              <Route path="/cadastrar" element={<Cadastrar />} />
              <Route path="/musica/:id" element={<Musica />} />
              <Route path="/tocando" element={<Tocando />} />
              <Route
                element={
                  <RotaProtegida>
                    <Outlet />
                  </RotaProtegida>
                }
              >
                <Route path="/" element={<Inicio />} />
                <Route path="/buscar" element={<Buscar />} />
                <Route path="/favoritos" element={<Favoritos />} />
                <Route path="/playlists" element={<Playlists />} />
                <Route path="/playlist/:id" element={<Playlist />} />
                <Route path="/buscar/playlist/:id" element={<Playlist />} />
                <Route path="/publicar" element={<Publicar />} />
                <Route path="/painel" element={<Painel />} />
                {/* A edição reaproveita o formulário de publicação (fase 5). */}
                <Route path="/musica/:id/editar" element={<Publicar />} />
              </Route>
            </Route>
          </Routes>
        </PlayerProvider>
        </FavoritosProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
