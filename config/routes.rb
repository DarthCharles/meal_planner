Rails.application.routes.draw do
  # Browsers share one origin with the client, so the API lives under /api.
  scope "/api" do
    get "auth/sign_in", to: "sessions#new"
    get "auth/callback", to: "sessions#create"
    delete "auth/session", to: "sessions#destroy"
    get "me", to: "me#show"
    delete "me", to: "me#destroy"
    post "realtime/tickets", to: "realtime_tickets#create"
    get "household", to: "households#show"
    patch "household", to: "households#update"
    post "household/members", to: "household_members#create"
    post "household/members/:id/set_password_link", to: "household_members#set_password_link"
    delete "household/members/:id", to: "household_members#destroy"
    resources :meals, only: %i[index show create destroy]
    put "meals/:id", to: "meals#update"
    get "cookbook", to: "cookbook#index"
    post "cookbook/copies", to: "cookbook#create_copies"
    get "home", to: "home#show"
    resources :menus, only: %i[index show create] do
      post :regenerate, on: :member
      resources :slots, only: [] do
        get :options, on: :member
      end
      patch "slots/:id", to: "slots#update"
      resources :swaps, only: :create
      resource :shopping_preview, only: :show
      resource :shopping_list, only: %i[show create] do
        post :refresh
        patch "items/:id", to: "shopping_list_items#update"
      end
    end
    patch "menus/:id", to: "menus#update"

    resources :meal_types, only: :index
    resources :shopping_categories, only: :index
    resources :units, only: :index
    resources :ingredients, only: %i[index create destroy]
    patch "ingredients/:id", to: "ingredients#update"
    put "ingredients/:id/buying", to: "ingredients#buying"

    get "settings", to: "settings#show"
    patch "settings", to: "settings#update"
  end
end
