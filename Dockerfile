# The Rails API as Vercel builds it. The Ruby version matches .ruby-version.
# The build needs no secrets or database: nothing here boots the application.
FROM --platform=linux/amd64 ruby:3.4.12-slim AS base
WORKDIR /rails
ENV RAILS_ENV="production" \
    BUNDLE_DEPLOYMENT="1" \
    BUNDLE_PATH="/usr/local/bundle" \
    BUNDLE_WITHOUT="development:test"

FROM base AS build
RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y build-essential && \
    rm -rf /var/lib/apt/lists/*
COPY Gemfile Gemfile.lock ./
RUN bundle install && \
    rm -rf ~/.bundle "${BUNDLE_PATH}"/ruby/*/cache && \
    bundle exec bootsnap precompile -j 1 --gemfile
# Named one by one: a Vercel CLI deploy does not upload .dockerignore.
COPY config.ru Rakefile ./
COPY app app
COPY bin bin
COPY config config
COPY db db
COPY lib lib
RUN bundle exec bootsnap precompile -j 1 app/ lib/ config/

FROM base
RUN groupadd --system --gid 1000 rails && \
    useradd rails --uid 1000 --gid 1000 --create-home --shell /bin/bash
COPY --from=build "${BUNDLE_PATH}" "${BUNDLE_PATH}"
COPY --from=build /rails /rails
RUN mkdir -p log tmp/pids tmp/cache && chown -R rails:rails log tmp
USER 1000:1000
# Puma listens on PORT, or 3000. Migrations run before a release, not here.
CMD ["./bin/rails", "server", "-b", "0.0.0.0"]
