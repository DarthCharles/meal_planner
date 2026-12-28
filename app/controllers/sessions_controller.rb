# Signs a browser in through Auth0 and out again. Sign-in runs as page
# navigations, so its failures redirect to the client instead of returning JSON.
class SessionsController < ApplicationController
  skip_before_action :authenticate_request!

  def new
    sign_in = SignInService.new.start(return_to: string_param(:return_to), locale: string_param(:locale))
    write_pending_sign_in(sign_in.pending)
    redirect_to sign_in.url, allow_other_host: true
  rescue SignInService::Failed => error
    fail_sign_in(error.message)
  end

  def create
    sign_in = SignInService.new
    pending = pending_sign_in
    sign_in.check_state!(pending: pending, state: string_param(:state))
    # Only the callback that answers it uses it up, so a stale or foreign one
    # leaves it in place.
    delete_pending_sign_in
    identity = sign_in.finish(pending: pending, code: string_param(:code), error: string_param(:error))
    user = UserSyncService.new.call(identity: identity, locale: pending["locale"])
    session = SessionService.new.start(user: user) if user
    return redirect_to_client("/?sign_in=no_account") unless session

    write_session_cookie(session.token, session.expires_at)
    redirect_to_client(pending.fetch("return_to"))
  rescue UserSyncService::EmailInUse
    redirect_to_client("/?sign_in=email_in_use")
  rescue SignInService::Failed, UserSyncService::Failed => error
    fail_sign_in(error.message)
  rescue ActiveRecord::StatementInvalid => error
    raise unless DatabaseError.busy?(error)

    fail_sign_in("the database is busy")
  end

  def destroy
    SessionService.new.end(token: session_token)
    delete_session_cookie
    render json: { data: SignOutSerializer.call(SignInService.new) }
  end

  private

  def fail_sign_in(reason)
    logger.warn("Sign-in failed: #{reason}")
    redirect_to_client("/?sign_in=failed")
  end

  def redirect_to_client(path)
    redirect_to "#{Rails.application.config.x.app_origin}#{path}", allow_other_host: true
  end
end
