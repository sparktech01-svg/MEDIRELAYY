import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const updateSession = async (request: NextRequest) => {
  // Create an unmodified response
  let supabaseResponse = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    supabaseUrl!,
    supabaseKey!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    },
  );

  // IMPORTANT: Avoid writing any logic between createServerClient and
  // supabase.auth.getUser(). A simple mistake could compromise auth.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const patientMriCookie = request.cookies.get('medirelay_patient_mri')?.value;
  const hospitalIdCookie = request.cookies.get('medirelay_hospital_id')?.value;

  // Protect /patient routes
  if (pathname.startsWith('/patient') && !user && !patientMriCookie) {
    const url = request.nextUrl.clone();
    url.pathname = '/login/patient';
    return NextResponse.redirect(url);
  }

  // Protect /hospital routes
  if (pathname.startsWith('/hospital') && !user && !hospitalIdCookie) {
    const url = request.nextUrl.clone();
    url.pathname = '/login/hospital';
    return NextResponse.redirect(url);
  }

  // Redirect logged in user from root to their dashboard
  if (pathname === '/' && user) {
    const role = user.user_metadata?.role || (user.email?.includes('demo.health') ? 'patient' : 'hospital');
    const url = request.nextUrl.clone();
    url.pathname = role === 'patient' ? '/patient/dashboard' : '/hospital/dashboard';
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
};

export const createClient = (request: NextRequest) => {
  return updateSession(request);
};
