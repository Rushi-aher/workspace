import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Keep successfully fetched data fresh for 1 minute.
      staleTime: 60 * 1000,

      // Keep unused cached data for 30 minutes.
      gcTime: 30 * 60 * 1000,

      // Do not refetch just because the browser
      // window receives focus.
      refetchOnWindowFocus: false,

      // Do not automatically refetch when a component
      // mounts if the cached data is still fresh.
      refetchOnMount: false,

      // Retry failed requests once.
      retry: 1,
    },
  },
})

function Providers({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  )
}

export default Providers
