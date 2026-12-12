// Updated: 2026-12-12
  async function handlePiSignIn() {
    setErrorMsg(null);
    const pi = getPiSdk();

    if (!pi || typeof pi.authenticate !== "function") {
      setErrorMsg(
        isAr
          ? "يرجى فتح التطبيق داخل متصفح Pi عبر الرابط المعتمد (trustmesh4419.pinet.com)."
          : "Please open this app inside Pi Browser via the authorized PiNet link (trustmesh4419.pinet.com)."
      );
      return;
    }

    setLoading(true);
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    try {
      const authPromise = pi.authenticate(["username"], (incompletePayment) => {
        console.warn("Incomplete payment found:", incompletePayment);
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(
            new Error(
              isAr
                ? "انتهت مهلة الاستجابة من Pi SDK. تأكد من الفتح داخل Pi Browser."
                : "Pi SDK authentication timed out. Make sure you are inside Pi Browser."
            )
          );
        }, 12000);
      });

      const authResult = await Promise.race([authPromise, timeoutPromise]);

      if (authResult?.accessToken && authResult?.user) {
        localStorage.setItem("pi_access_token", authResult.accessToken);
        localStorage.setItem("pi_user_uid", authResult.user.uid);
        localStorage.setItem("pi_user_username", authResult.user.username);

        if (onUserChange) {
          onUserChange({
            uid: authResult.user.uid,
            username: authResult.user.username,
            accessToken: authResult.accessToken,
          });
        }
      }
    } catch (err: any) {
      console.error("Pi.authenticate Error:", err);
      const exactError =
        typeof err === "string" ? err : err?.message || "Authentication failed";
      setErrorMsg(isAr ? `تعذر تسجيل الدخول: ${exactError}` : `Sign-in failed: ${exactError}`);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      setLoading(false);
    }
  }
