import { Masthead } from '@/app/Masthead'

/**
 * Where visitors can report a problem. The error screens ask people to email
 * it the details. Set to null to hide the line.
 */
const CONTACT_EMAIL: string | null = 'leannejanuary@gmail.com'

/** Shown if loading fails, with the details folded away. */
export function LoadError({ message }: { message: string }) {
  return <ErrorScreen title="The shots didn't load" details={message} />
}

/** A full-page error: what happened, a reload button, and the details folded away. */
export function ErrorScreen({ title, details }: { title: string; details: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Masthead />
      <main className="grid flex-1 place-items-center px-6 py-10">
        <div role="alert" className="flex w-full max-w-[520px] flex-col gap-3">
          <h1 className="m-0 font-display text-[30px] font-bold">{title}</h1>
          <p className="m-0 text-[15px] text-chalk/90">
            {CONTACT_EMAIL ? (
              <>
                Try reloading the page. If it keeps happening, email us at{' '}
                <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-chalk underline">
                  {CONTACT_EMAIL}
                </a>{' '}
                with the details below.
              </>
            ) : (
              'Try reloading the page. If it keeps happening, the details below say what went wrong.'
            )}
          </p>
          <button type="button" onClick={() => window.location.reload()} className="btn-primary self-start">
            Reload page
          </button>
          <details className="text-[13px] text-chalk/85">
            <summary className="cursor-pointer">Details</summary>
            <pre className="mt-2 overflow-auto rounded-lg bg-grass-deep p-4 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-chalk">
              {details}
            </pre>
          </details>
        </div>
      </main>
    </div>
  )
}
