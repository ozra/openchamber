import { useRef } from 'react';
import { streamPerfCount } from '@/stores/utils/streamDebug';

export function useSidebarRenderAttribution<Sources extends object>(sources: Sources) {
  const previousSourcesRef = useRef<Sources | null>(null);
  const previousSources = previousSourcesRef.current;
  if (previousSources) {
    let attributed = false;
    for (const source in sources) {
      if (Object.hasOwn(sources, source) && !Object.is(previousSources[source], sources[source])) {
        streamPerfCount(`ui.session_sidebar.source.${source}`);
        attributed = true;
      }
    }
    if (!attributed) {
      streamPerfCount('ui.session_sidebar.source.parent_or_context');
    }
  }
  previousSourcesRef.current = sources;
}
