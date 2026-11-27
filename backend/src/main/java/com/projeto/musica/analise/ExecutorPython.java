package com.projeto.musica.analise;

import com.projeto.musica.config.AppProperties;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Path;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class ExecutorPython implements ExecutorReconhecimento {

	private static final Logger log = LoggerFactory.getLogger(ExecutorPython.class);

	private final String python;
	private final String modelo;
	private final Path script;

	public ExecutorPython(AppProperties props) {
		AppProperties.Whisper w = props.whisper();
		this.python = w == null || vazio(w.python()) ? "python" : w.python();
		this.modelo = w == null || vazio(w.modelo()) ? "small" : w.modelo();
		// Relativo: resolvido a partir do diretório de trabalho da API (backend/).
		this.script = Path.of(w == null || vazio(w.script()) ? "../ferramentas/transcricao/reconhecer.py" : w.script())
				.toAbsolutePath().normalize();
	}

	private static boolean vazio(String s) {
		return s == null || s.isBlank();
	}

	@Override
	public ProcessoReconhecimento iniciar(Path audio) throws IOException {
		ProcessBuilder pb = new ProcessBuilder(python, script.toString(), audio.toAbsolutePath().toString(),
				"--modelo", modelo, "--dispositivo", "cpu");
		pb.redirectErrorStream(true);
		pb.environment().put("PYTHONIOENCODING", "utf-8");
		Process processo = pb.start();
		return new ProcessoReconhecimento() {
			@Override
			public InputStream saida() {
				return processo.getInputStream();
			}

			@Override
			public void destruir() {
				// Mata também os descendentes (ex.: o python filho de um lançador), senão sobram órfãos.
				processo.descendants().forEach(ProcessHandle::destroyForcibly);
				processo.destroyForcibly();
			}
		};
	}

	@Override
	public boolean verificar() {
		Process processo = null;
		try {
			ProcessBuilder pb = new ProcessBuilder(python, script.toString(), "--verificar");
			pb.redirectErrorStream(true);
			pb.redirectOutput(ProcessBuilder.Redirect.DISCARD);
			processo = pb.start();
			if (!processo.waitFor(60, TimeUnit.SECONDS)) {
				log.warn("Reconhecimento da letra indisponível: --verificar não terminou (script: {}).", script);
				return false;
			}
			if (processo.exitValue() != 0) {
				log.warn("Reconhecimento da letra indisponível: faster-whisper não encontrado (python: {}, script: {}).",
						python, script);
				return false;
			}
			return true;
		}
		catch (IOException e) {
			log.warn("Reconhecimento da letra indisponível: não foi possível rodar o Python (python: {}, script: {}): {}",
					python, script, e.getMessage());
			return false;
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			return false;
		}
		finally {
			if (processo != null) {
				processo.destroyForcibly();
			}
		}
	}
}
