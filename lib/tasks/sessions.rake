namespace :sessions do
  desc "Create a session for a member and print its cookie for API tools (EMAIL=address)"
  task create: :environment do
    abort "sessions:create does not run in production" if Rails.env.production?

    email = ENV["EMAIL"].presence || abort("Usage: bin/rails sessions:create EMAIL=address")
    user = User.with_active_account.find_by(email: email)
    session = SessionService.new.start(user: user) if user
    abort "No active account has that email" unless session

    puts "#{SessionCookies.session_name}=#{session.token}"
  end
end
