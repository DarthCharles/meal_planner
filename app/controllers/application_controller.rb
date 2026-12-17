class ApplicationController < ActionController::API
  include RequestParams

  rescue_from ActiveRecord::StatementInvalid, with: :render_database_error
  rescue_from ActiveRecord::RecordNotFound, with: :render_record_not_found
  rescue_from ActiveRecord::RecordInvalid, with: :render_record_invalid
  rescue_from ApplicationError, with: :render_error

  before_action :authenticate_request!

  private

  attr_reader :current_user, :current_membership, :current_household

  def authenticate_request!
    no_store
    identity = AuthenticationService.new.call(token: bearer_token)
    @current_user = UserSyncService.new.call(identity: identity)
    raise ApplicationError.forbidden(:account_required) unless current_user

    @current_membership = current_user.membership
    @current_household = current_membership.household
    join_household! if current_membership.invited?
  end

  def join_household!
    membership = Membership.active.where(id: current_membership.id)
    now = Time.current
    current_membership.joined_at = if membership.invited.update_all(joined_at: now) == 1
      now
    else
      membership.pick(:joined_at) || raise(ApplicationError.forbidden(:account_required))
    end
  end

  def bearer_token
    request.get_header("HTTP_AUTHORIZATION").to_s[/\ABearer +([^\s].*)\z/i, 1]
  end

  def render_error(error)
    if error.kind == :unauthenticated
      response.headers["WWW-Authenticate"] =
        bearer_token ? 'Bearer error="invalid_token"' : "Bearer"
    end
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

  # SQLite reports a lock held past its busy timeout as StatementTimeout; other
  # statement errors are bugs and propagate.
  def render_database_error(error)
    raise error unless error.is_a?(ActiveRecord::StatementTimeout) || error.cause.is_a?(SQLite3::BusyException)

    render_error(ApplicationError.unavailable(:database_busy))
  end
end
