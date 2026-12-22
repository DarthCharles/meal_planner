# Reads and writes the two sign-in cookies. Scripts can read neither. Over
# HTTPS their names carry prefixes that make the browser refuse a copy set
# without `Secure` and `HttpOnly` or by another host. Plain HTTP is only used
# on this computer, where Safari refuses secure cookies.
module SessionCookies
  extend ActiveSupport::Concern

  PENDING_LIFETIME = 10.minutes

  included { include ActionController::Cookies }

  def self.secure? = Rails.application.config.x.app_origin.start_with?("https://")
  def self.session_name = prefixed("comal_session")
  def self.pending_name = prefixed("comal_sign_in")
  def self.prefixed(name) = secure? ? "__Host-Http-#{name}" : name
  private_class_method :prefixed

  private

  def session_token = cookies[SessionCookies.session_name]

  def write_session_cookie(token, expires_at)
    cookies[SessionCookies.session_name] = cookie_options(:strict).merge(value: token, expires: expires_at)
  end

  def delete_session_cookie
    cookies.delete(SessionCookies.session_name, cookie_options(:strict))
  end

  # `Lax`, because the redirect back from Auth0 has to carry it.
  def write_pending_sign_in(pending)
    cookies.encrypted[SessionCookies.pending_name] =
      cookie_options(:lax).merge(value: pending, expires: PENDING_LIFETIME)
  end

  def pending_sign_in = cookies.encrypted[SessionCookies.pending_name]

  def delete_pending_sign_in
    cookies.delete(SessionCookies.pending_name, cookie_options(:lax))
  end

  def cookie_options(same_site)
    { path: "/", httponly: true, secure: SessionCookies.secure?, same_site: same_site }
  end
end
