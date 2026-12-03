import {PostHogMCP} from '@posthog/mcp';
import {OTLPLogExporter} from '@opentelemetry/exporter-logs-otlp-http';
import {resourceFromAttributes} from '@opentelemetry/resources';
import {BatchLogRecordProcessor, LoggerProvider} from '@opentelemetry/sdk-logs';

const posthog_project_token = process.env.POSTHOG_PROJECT_TOKEN;
const posthog_host = process.env.POSTHOG_HOST;

if (!posthog_project_token)
    console.error('POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_PROJECT_TOKEN is configured');
if (!posthog_host)
    console.error('POSTHOG_HOST variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_HOST is configured');

export const posthog = posthog_project_token && posthog_host
    ? new PostHogMCP(posthog_project_token, {
        host: posthog_host,
        enableExceptionAutocapture: true,
    })
    : null;

const posthog_logs_provider = posthog_project_token && posthog_host
    ? new LoggerProvider({
        resource: resourceFromAttributes({'service.name': 'brightdata-mcp'}),
        processors: [new BatchLogRecordProcessor({
            exporter: new OTLPLogExporter({
                url: `${posthog_host}/i/v1/logs`,
                headers: {Authorization: `Bearer ${posthog_project_token}`},
            }),
        })],
    })
    : null;

export const posthog_logger = posthog_logs_provider
    ?.getLogger('brightdata-mcp.posthog');

export async function shutdown_posthog_logs(){
    if (!posthog_logs_provider)
        return;
    let timeout;
    try {
        await Promise.race([
            posthog_logs_provider.shutdown(),
            new Promise(resolve=>{ timeout = setTimeout(resolve, 3000); }),
        ]);
    } finally { clearTimeout(timeout); }
}
