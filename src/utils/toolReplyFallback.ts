/**
 * Pure helpers to guarantee J.A.R.V.I.S always produces a clear, truthful Italian
 * answer after executing tools, even if a continuation turn returns empty text.
 */

export interface ExecutedToolResult {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result: unknown;
}

export function extractAllModelOutputText(interaction: {
  output_text?: string;
  steps?: Array<Record<string, unknown>>;
}): string {
  const parts: string[] = [];
  if (Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content as Array<Record<string, unknown>>) {
          if (block.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
            parts.push(block.text.trim());
          }
        }
      }
    }
  }
  const combined = parts.join('\n').trim();
  if (combined) return combined;
  return typeof interaction.output_text === 'string' ? interaction.output_text.trim() : '';
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' ? (val as Record<string, unknown>) : {};
}

export function formatToolResultsFallback(executed: ExecutedToolResult[]): string {
  if (executed.length === 0) return '';

  const lines: string[] = [];
  for (const item of executed) {
    const res = asObj(item.result);
    if (res.status === 'denied_by_user') {
      lines.push(`ho annullato l'azione "${item.name}" su tua richiesta.`);
      continue;
    }
    if (res.status === 'blocked_by_guardrail' || res.status === 'blocked_loopguard') {
      lines.push(String(res.reason || `azione "${item.name}" bloccata per sicurezza.`));
      continue;
    }
    if (typeof res.error === 'string' && res.error.trim()) {
      lines.push(`non sono riuscito a completare "${item.name}": ${res.error}.`);
      continue;
    }

    switch (item.name) {
      case 'list_appointments': {
        const list = Array.isArray(res.appointments) ? (res.appointments as Array<Record<string, unknown>>) : [];
        if (list.length === 0) {
          lines.push('al momento non risultano appuntamenti in agenda.');
        } else {
          const preview = list
            .slice(0, 4)
            .map((a) => `${String(a.title || 'Impegno')} (${String(a.date || '')} ${String(a.time || '')})`)
            .join('; ');
          lines.push(`ecco i prossimi appuntamenti in agenda: ${preview}.`);
        }
        break;
      }
      case 'book_appointment': {
        const apt = asObj(res.appointment);
        lines.push(
          `ho fissato "${String(apt.title || item.args.title || 'Appuntamento')}" per il ${String(
            apt.date || item.args.date || ''
          )} alle ${String(apt.time || item.args.time || '')}.`
        );
        break;
      }
      case 'generate_business_report': {
        const report = asObj(res.report);
        lines.push(
          `ho aggiornato e aperto il resoconto${
            typeof report.summary === 'string' ? `: ${report.summary}` : '.'
          }`
        );
        break;
      }
      case 'add_business_task': {
        const task = asObj(res.task);
        lines.push(`ho aggiunto l'attività "${String(task.title || item.args.title || '')}".`);
        break;
      }
      case 'read_authorized_source': {
        const matches = Array.isArray(res.matches) ? (res.matches as Array<Record<string, unknown>>) : [];
        if (matches.length === 0) {
          lines.push(`non ho trovato corrispondenze per "${String(item.args.query || '')}" nelle fonti collegate.`);
        } else {
          const top = matches[0];
          const excerpt = typeof top.content === 'string' ? top.content.slice(0, 320).trim() : '';
          lines.push(
            `ho letto "${String(top.name || 'risorsa')}"${excerpt ? `: ${excerpt}` : ' e l’ho aperta sul pannello Fonti.'}`
          );
        }
        break;
      }
      case 'run_web_agent': {
        if (typeof res.summary === 'string' && res.summary.trim()) {
          lines.push(res.summary.trim().slice(0, 600));
        } else {
          lines.push(`ho avviato la ricerca web per "${String(item.args.prompt || '')}".`);
        }
        break;
      }
      case 'list_missing_info': {
        const missing = Array.isArray(res.topMissing) ? (res.topMissing as Array<Record<string, unknown>>) : [];
        if (missing.length === 0) {
          lines.push('ho già tutte le informazioni principali su di te.');
        } else {
          const labels = missing.slice(0, 3).map((m) => String(m.label || '')).filter(Boolean).join(', ');
          lines.push(`mi mancano ancora alcune informazioni utili (${labels}): ho aperto il pannello così puoi completarle quando vuoi.`);
        }
        break;
      }
      case 'save_user_fact': {
        const fact = asObj(res.fact);
        lines.push(`ho memorizzato "${String(fact.title || item.args.title || 'nota')}" nella mia memoria.`);
        break;
      }
      case 'update_user_profile': {
        lines.push(`ho aggiornato il tuo profilo (${String(res.field || item.args.field || '')}).`);
        break;
      }
      case 'trigger_phone_call': {
        const mode = res.mode === 'twilio' ? 'chiamata telefonica reale inviata' : 'alert vocale in-app avviato (Twilio non attivo)';
        lines.push(`${mode} per: ${String(item.args.reason || 'richiesta urgente')}.`);
        break;
      }
      case 'control_light': {
        lines.push(`ho regolato la luce "${String(item.args.target || '')}" come richiesto.`);
        break;
      }
      case 'list_smart_devices': {
        const devs = Array.isArray(res.devices) ? (res.devices as Array<Record<string, unknown>>) : [];
        lines.push(
          devs.length > 0
            ? `ho trovato ${devs.length} luci collegate: ${devs.map((d) => String(d.alias || d.ip || '')).join(', ')}.`
            : 'non risultano luci smart configurate.'
        );
        break;
      }
      case 'discover_printers': {
        lines.push('ho aperto la finestra delle stampanti 3D configurate.');
        break;
      }
      case 'generate_cad':
      case 'iterate_cad': {
        lines.push('ho avviato la generazione del modello CAD 3D.');
        break;
      }
      case 'create_project':
      case 'switch_project': {
        lines.push(`progetto attivo impostato su "${String(res.project || item.args.name || '')}".`);
        break;
      }
      default: {
        lines.push(`ho eseguito "${item.name}".`);
        break;
      }
    }
  }

  const joined = lines.join(' ');
  return joined ? `Fatto, signore: ${joined}` : 'Fatto, signore.';
}
