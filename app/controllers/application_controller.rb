class ApplicationController < ActionController::API
  include RequestParams
  include SessionCookies

  rescue_from ActiveRecord::StatementInvalid, with: :render_database_error
  rescue_from ActiveRecord::RecordNotFound, with: :render_record_not_found
  rescue_from ActiveRecord::RecordInvalid, with: :render_record_invalid
  rescue_from ApplicationError, with: :render_error

  before_action :no_store
  before_action :verify_origin!
  before_action :authenticate_request!
  before_action :reject_null_characters!

  private

  attr_reader :current_user, :current_membership, :current_household

  # The browser sends the session cookie by itself, so a request that can
  # change data must also come from Comal's own pages.
  def verify_origin!
    return if request.get? || request.head?
    return if request.origin == Rails.application.config.x.app_origin

    raise ApplicationError.forbidden(:invalid_origin)
  end

  def authenticate_request!
    sessions = SessionService.new
    session = sessions.find(token: session_token)
    raise ApplicationError.unauthenticated(:unauthenticated) unless session

    @current_user = session.user
    @current_membership = current_user.membership
    @current_household = current_membership.household
    renewed_until = sessions.renew(session: session)
    write_session_cookie(session_token, renewed_until) if renewed_until
  end

  def render_error(error)
    render json: { error: ApplicationErrorSerializer.call(error) }, status: error.status
  end

  def render_record_invalid(error)
    render_error(ApplicationError.from_errors(error.record.errors))
  end

  # The model's code, as find_uuid! raises it: `menu_not_found` for Menu.
  def render_record_not_found(error)
    model = error.model.to_s.safe_constantize
    render_error(ApplicationError.not_found(model.respond_to?(:not_found_code) ? model.not_found_code : "record_not_found"))
  end

  def render_database_error(error)
    raise error unless DatabaseError.busy?(error)

    render_error(ApplicationError.unavailable(:database_busy))
  end
end
