# Rails verifies access tokens and manages logins for the Comal API.
settings = Rails.application.config.x.auth0
credentials = Rails.application.credentials
%i[issuer audience spa_client_id postman_client_id claims_namespace
   management_client_id management_client_secret database_connection].each do |key|
  settings[key] = ENV["AUTH0_#{key.upcase}"].presence || credentials.dig(:auth0, key).presence
end
settings.claims_namespace ||= "https://comal.app/claims"
settings.database_connection ||= "Username-Password-Authentication"

if settings.issuer && !settings.issuer.end_with?("/")
  raise "AUTH0_ISSUER must end with a trailing slash"
end

required = %i[issuer audience spa_client_id]
required += %i[management_client_id management_client_secret] if Rails.env.production?
missing = required.select { |key| settings[key].blank? }
if missing.any?
  message = "Missing Auth0 configuration: #{missing.map { |key| "AUTH0_#{key.upcase}" }.join(', ')}"
  raise message if Rails.env.production?
  Rails.logger.warn("#{message}. API requests require Auth0 configuration to authenticate.") if Rails.env.development?
end
