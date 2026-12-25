package application

import (
	"context"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/cloud-shadow/platform/services/backend/internal/config"
	knowledgeapi "github.com/cloud-shadow/platform/services/backend/internal/gen/knowledgeapi"
	identityapp "github.com/cloud-shadow/platform/services/backend/internal/identity/application"
	knowledgedb "github.com/cloud-shadow/platform/services/backend/internal/knowledge/infrastructure/knowledgedb"
)

var (
	ErrForbidden = errors.New("forbidden")
	ErrNotFound  = errors.New("not found")
)

type ListOptions struct {
	Type, Query, PlaceCode, TraditionCode, PeriodCode, Sort, Visibility string
	Page, PageSize                                                      int
}

type Service struct {
	queries *knowledgedb.Queries
	config  config.Config
}

func NewService(database *sql.DB, cfg config.Config) *Service {
	return &Service{queries: knowledgedb.New(database), config: cfg}
}

func (s *Service) AuthorizeVisibility(ctx context.Context, visibility string) error {
	if visibility != "internal" {
		return nil
	}
	if s.config.AllowsAnonymousInternalPreview() {
		return nil
	}
	principal, ok := identityapp.PrincipalFromContext(ctx)
	if !ok || !principal.HasPermission("content.read.internal") {
		return ErrForbidden
	}
	return nil
}

func (s *Service) List(ctx context.Context, options ListOptions) (knowledgeapi.CulturalEntityPage, error) {
	if err := s.AuthorizeVisibility(ctx, options.Visibility); err != nil {
		return knowledgeapi.CulturalEntityPage{}, err
	}
	if options.Page < 1 {
		options.Page = 1
	}
	if options.PageSize < 1 {
		options.PageSize = 12
	}
	if options.PageSize > 50 {
		options.PageSize = 50
	}
	if options.Sort == "" {
		options.Sort = "name"
	}
	if options.Visibility == "" {
		options.Visibility = "public"
	}
	params := knowledgedb.ListEntitiesParams{
		EntityType: options.Type, SearchQuery: options.Query,
		PlaceCode: nullable(options.PlaceCode), TraditionCode: nullable(options.TraditionCode),
		PeriodCode: options.PeriodCode, Visibility: options.Visibility, SortCode: options.Sort,
		Offset: int32((options.Page - 1) * options.PageSize), Limit: int32(options.PageSize),
	}
	rows, err := s.queries.ListEntities(ctx, params)
	if err != nil {
		return knowledgeapi.CulturalEntityPage{}, err
	}
	count, err := s.queries.CountEntities(ctx, knowledgedb.CountEntitiesParams{
		EntityType: options.Type, SearchQuery: options.Query, PlaceCode: nullable(options.PlaceCode),
		TraditionCode: nullable(options.TraditionCode), PeriodCode: options.PeriodCode, Visibility: options.Visibility,
	})
	if err != nil {
		return knowledgeapi.CulturalEntityPage{}, err
	}
	items := make([]knowledgeapi.CulturalEntitySummary, 0, len(rows))
	for _, row := range rows {
		item, err := s.summaryFromRow(ctx, row)
		if err != nil {
			return knowledgeapi.CulturalEntityPage{}, err
		}
		items = append(items, item)
	}
	return knowledgeapi.CulturalEntityPage{
		Items: items, Page: options.Page, PageSize: options.PageSize, Total: int(count),
		Visibility: knowledgeapi.CulturalEntityPageVisibility(options.Visibility),
	}, nil
}

func (s *Service) Discovery(ctx context.Context, visibility string) (knowledgeapi.ContentDiscovery, error) {
	if visibility == "" {
		visibility = "public"
	}
	if err := s.AuthorizeVisibility(ctx, visibility); err != nil {
		return knowledgeapi.ContentDiscovery{}, err
	}
	definitions := []struct {
		entityType knowledgeapi.CulturalEntityType
		label      string
	}{
		{knowledgeapi.CulturalObject, "影偶与藏品"},
		{knowledgeapi.Tradition, "地域与流派"},
		{knowledgeapi.CraftProcess, "制作与操演"},
		{knowledgeapi.HistoricalEvent, "历史脉络"},
		{knowledgeapi.Play, "剧目与人物"},
	}
	entries := make([]knowledgeapi.DiscoveryEntry, 0, len(definitions))
	for _, definition := range definitions {
		count, err := s.queries.CountEntities(ctx, knowledgedb.CountEntitiesParams{EntityType: string(definition.entityType), SearchQuery: "", PlaceCode: nullable(""), TraditionCode: nullable(""), PeriodCode: "", Visibility: visibility})
		if err != nil {
			return knowledgeapi.ContentDiscovery{}, err
		}
		entries = append(entries, knowledgeapi.DiscoveryEntry{Type: definition.entityType, Label: definition.label, Count: int(count)})
	}
	featured, err := s.List(ctx, ListOptions{Visibility: visibility, Page: 1, PageSize: 6, Sort: "newest"})
	if err != nil {
		return knowledgeapi.ContentDiscovery{}, err
	}
	publicationStatus := knowledgeapi.Available
	if len(featured.Items) == 0 {
		publicationStatus = knowledgeapi.Empty
	}
	return knowledgeapi.ContentDiscovery{
		Visibility: knowledgeapi.ContentDiscoveryVisibility(visibility), Entries: entries,
		Featured: featured.Items, PublicationStatus: publicationStatus,
	}, nil
}

func (s *Service) Get(ctx context.Context, publicID uuid.UUID, visibility string) (knowledgeapi.CulturalEntity, error) {
	if visibility == "" {
		visibility = "public"
	}
	if err := s.AuthorizeVisibility(ctx, visibility); err != nil {
		return knowledgeapi.CulturalEntity{}, err
	}
	row, err := s.queries.GetEntity(ctx, knowledgedb.GetEntityParams{PublicID: publicID.String(), Visibility: visibility})
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return knowledgeapi.CulturalEntity{}, ErrNotFound
		}
		return knowledgeapi.CulturalEntity{}, err
	}
	summary, err := s.summaryFromEntityRow(ctx, row)
	if err != nil {
		return knowledgeapi.CulturalEntity{}, err
	}
	sources, err := s.sources(ctx, row.ResourceID)
	if err != nil {
		return knowledgeapi.CulturalEntity{}, err
	}
	relations, err := s.relations(ctx, row.ResourceID, visibility)
	if err != nil {
		return knowledgeapi.CulturalEntity{}, err
	}
	details, err := s.details(ctx, row)
	if err != nil {
		return knowledgeapi.CulturalEntity{}, err
	}
	dataGaps := append([]string{}, summary.DataGaps...)
	if len(sources) == 0 {
		dataGaps = append(dataGaps, "sources")
	}
	return knowledgeapi.CulturalEntity{
		Id: summary.Id, Type: summary.Type, Name: summary.Name, Summary: summary.Summary,
		Visibility: knowledgeapi.CulturalEntityVisibility(summary.Visibility), ReviewStatus: summary.ReviewStatus,
		PlaceCode: summary.PlaceCode, TraditionCode: summary.TraditionCode, PeriodCode: summary.PeriodCode,
		Media: summary.Media, DataGaps: dataGaps, Details: details, Sources: sources, Relations: relations,
	}, nil
}

func (s *Service) Relations(ctx context.Context, publicID uuid.UUID, visibility string) ([]knowledgeapi.CulturalRelation, error) {
	if visibility == "" {
		visibility = "public"
	}
	if err := s.AuthorizeVisibility(ctx, visibility); err != nil {
		return nil, err
	}
	row, err := s.queries.GetEntity(ctx, knowledgedb.GetEntityParams{PublicID: publicID.String(), Visibility: visibility})
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return s.relations(ctx, row.ResourceID, visibility)
}

func (s *Service) summaryFromRow(ctx context.Context, row knowledgedb.ListEntitiesRow) (knowledgeapi.CulturalEntitySummary, error) {
	publicID, err := uuidFromHex(row.PublicIDHex)
	if err != nil {
		return knowledgeapi.CulturalEntitySummary{}, err
	}
	media, err := s.media(ctx, row.ResourceID, row.CanonicalName)
	if err != nil {
		return knowledgeapi.CulturalEntitySummary{}, err
	}
	dataGaps := gaps(row.Summary.Valid, len(media) > 0)
	return knowledgeapi.CulturalEntitySummary{
		Id: publicID, Type: knowledgeapi.CulturalEntityType(row.ResourceTypeCode), Name: row.CanonicalName,
		Summary: optional(row.Summary), Visibility: knowledgeapi.CulturalEntitySummaryVisibility(row.VisibilityCode),
		ReviewStatus: row.ReviewCode, PlaceCode: optional(row.PlaceCode), TraditionCode: optional(row.TraditionCode),
		MapRegionName: optional(row.MapRegionName), SchoolCode: optional(row.SchoolCode), SchoolName: optional(row.SchoolName),
		PeriodCode: optional(row.PeriodCode), Media: media, DataGaps: dataGaps,
	}, nil
}

func (s *Service) summaryFromEntityRow(ctx context.Context, row knowledgedb.GetEntityRow) (knowledgeapi.CulturalEntitySummary, error) {
	publicID, err := uuidFromHex(row.PublicIDHex)
	if err != nil {
		return knowledgeapi.CulturalEntitySummary{}, err
	}
	media, err := s.media(ctx, row.ResourceID, row.CanonicalName)
	if err != nil {
		return knowledgeapi.CulturalEntitySummary{}, err
	}
	var placeCode, traditionCode, periodCode *string
	if row.StandardCode.Valid {
		placeCode = &row.StandardCode.String
	}
	if row.TraditionCode.Valid {
		traditionCode = &row.TraditionCode.String
	}
	if row.ObjectDateLabel.Valid {
		periodCode = &row.ObjectDateLabel.String
	} else if row.HistoryDateLabel.Valid {
		periodCode = &row.HistoryDateLabel.String
	}
	return knowledgeapi.CulturalEntitySummary{
		Id: publicID, Type: knowledgeapi.CulturalEntityType(row.ResourceTypeCode), Name: row.CanonicalName,
		Summary: optional(row.Summary), Visibility: knowledgeapi.CulturalEntitySummaryVisibility(row.VisibilityCode),
		ReviewStatus: row.ReviewCode, PlaceCode: placeCode, TraditionCode: traditionCode,
		MapRegionName: optional(row.MapRegionName), SchoolCode: optional(row.SchoolCode), SchoolName: optional(row.SchoolName),
		PeriodCode: periodCode, Media: media, DataGaps: gaps(row.Summary.Valid, len(media) > 0),
	}, nil
}

func (s *Service) media(ctx context.Context, resourceID uint64, entityName string) ([]knowledgeapi.MediaSummary, error) {
	rows, err := s.queries.ListEntityMedia(ctx, resourceID)
	if err != nil {
		return nil, err
	}
	items := make([]knowledgeapi.MediaSummary, 0, len(rows))
	for _, row := range rows {
		publicID, err := uuidFromHex(row.AssetPublicIDHex)
		if err != nil {
			return nil, err
		}
		alt := "影像：" + entityName
		item := knowledgeapi.MediaSummary{AssetId: publicID, ProfileCode: "detail-lg", AltText: alt, RightsStatus: row.RightsCode, Caption: optional(row.Caption), LicenseCode: optional(row.LicenseCode), AttributionUrl: optional(row.AttributionUrl)}
		if row.AttributionText != "" {
			item.Attribution = &row.AttributionText
		}
		items = append(items, item)
	}
	return items, nil
}

func (s *Service) sources(ctx context.Context, resourceID uint64) ([]knowledgeapi.SourceSummary, error) {
	rows, err := s.queries.ListEntitySources(ctx, resourceID)
	if err != nil {
		return nil, err
	}
	items := make([]knowledgeapi.SourceSummary, 0, len(rows))
	for _, row := range rows {
		publicID, err := uuidFromHex(row.PublicIDHex)
		if err != nil {
			return nil, err
		}
		items = append(items, knowledgeapi.SourceSummary{Id: publicID, Title: row.Title, Type: row.SourceType, Publisher: optional(row.Publisher), Url: optional(row.CanonicalUrl), LicenseText: optional(row.LicenseText), VerificationStatus: row.VerificationStatus, Locator: optional(row.Locator)})
	}
	return items, nil
}

func (s *Service) relations(ctx context.Context, resourceID uint64, visibility string) ([]knowledgeapi.CulturalRelation, error) {
	rows, err := s.queries.ListEntityRelations(ctx, knowledgedb.ListEntityRelationsParams{EntityID: resourceID, Visibility: visibility})
	if err != nil {
		return nil, err
	}
	items := make([]knowledgeapi.CulturalRelation, 0, len(rows))
	for _, row := range rows {
		relationID, err := uuidFromHex(row.RelationPublicIDHex)
		if err != nil {
			return nil, err
		}
		entityID, err := uuidFromHex(row.OtherPublicIDHex)
		if err != nil {
			return nil, err
		}
		entity := knowledgeapi.CulturalEntitySummary{Id: entityID, Type: knowledgeapi.CulturalEntityType(row.ResourceTypeCode), Name: row.CanonicalName, Summary: optional(row.Summary), Visibility: knowledgeapi.CulturalEntitySummaryVisibility(row.VisibilityCode), ReviewStatus: row.ReviewCode, Media: []knowledgeapi.MediaSummary{}, DataGaps: gaps(row.Summary.Valid, false)}
		item := knowledgeapi.CulturalRelation{Id: relationID, Direction: knowledgeapi.CulturalRelationDirection(row.Direction), Type: row.RelationType, Entity: entity}
		sourceHex := databaseString(row.SourcePublicIDHex)
		if sourceHex != "" {
			sourceID, err := uuidFromHex(sourceHex)
			if err != nil {
				return nil, err
			}
			item.Source = &knowledgeapi.SourceSummary{Id: sourceID, Title: row.SourceTitle.String, Type: row.SourceType.String, Publisher: optional(row.Publisher), Url: optional(row.CanonicalUrl), LicenseText: optional(row.LicenseText), VerificationStatus: row.VerificationStatus}
		}
		items = append(items, item)
	}
	return items, nil
}

func (s *Service) details(ctx context.Context, row knowledgedb.GetEntityRow) (knowledgeapi.EntityDetails, error) {
	details := knowledgeapi.EntityDetails{}
	switch row.ResourceTypeCode {
	case "cultural_object":
		details.CulturalObject = &knowledgeapi.CulturalObjectDetails{DateLabel: optional(row.ObjectDateLabel), CultureLabel: optional(row.CultureLabel), Medium: optional(row.MediumText), Dimensions: optional(row.DimensionsText), Department: optional(row.Department), CreditLine: optional(row.CreditLine), HoldingOrganization: optional(row.HoldingOrganizationName)}
	case "place":
		details.Place = &knowledgeapi.PlaceDetails{Kind: optional(row.PlaceKind), StandardCode: optional(row.StandardCode), ParentName: optional(row.ParentPlaceName)}
	case "tradition":
		details.Tradition = &knowledgeapi.TraditionDetails{
			Code: optional(row.TraditionCode), PrimaryPlace: optional(row.TraditionPlaceName),
			MapRegionName: optional(row.MapRegionName), SchoolCode: optional(row.SchoolCode), SchoolName: optional(row.SchoolName),
			PopularAreas: optional(row.PopularAreas), StylingFeatures: optional(row.StylingFeatures),
			ColoringFeatures: optional(row.ColoringFeatures), SingingFeatures: optional(row.SingingFeatures),
			RepresentativePlays: optional(row.RepresentativePlays), HeritageLevel: optional(row.HeritageLevel),
			SourceNote: optional(row.SourceNote),
		}
	case "historical_event":
		details.Historical = &knowledgeapi.HistoricalDetails{StartYear: optionalInt(row.StartYear), EndYear: optionalInt(row.EndYear), DateLabel: optional(row.HistoryDateLabel), PrimaryPlace: optional(row.HistoryPlaceName)}
	case "craft_process":
		steps, err := s.queries.ListCraftSteps(ctx, row.ResourceID)
		if err != nil {
			return details, err
		}
		values := make([]struct {
			Description *string `json:"description,omitempty"`
			Name        string  `json:"name"`
			Order       int     `json:"order"`
		}, 0, len(steps))
		for _, step := range steps {
			values = append(values, struct {
				Description *string `json:"description,omitempty"`
				Name        string  `json:"name"`
				Order       int     `json:"order"`
			}{Description: optional(step.Description), Name: step.Name, Order: int(step.StepOrder)})
		}
		details.Craft = &knowledgeapi.CraftDetails{Steps: &values}
	}
	return details, nil
}

func nullable(value string) sql.NullString { return sql.NullString{String: value, Valid: true} }
func optional(value sql.NullString) *string {
	if !value.Valid || strings.TrimSpace(value.String) == "" {
		return nil
	}
	result := value.String
	return &result
}
func optionalInt(value sql.NullInt32) *int {
	if !value.Valid {
		return nil
	}
	result := int(value.Int32)
	return &result
}
func gaps(hasSummary, hasMedia bool) []string {
	result := []string{}
	if !hasSummary {
		result = append(result, "summary")
	}
	if !hasMedia {
		result = append(result, "media")
	}
	return result
}

func uuidFromHex(value string) (uuid.UUID, error) {
	decoded, err := hex.DecodeString(value)
	if err != nil {
		return uuid.Nil, err
	}
	result, err := uuid.FromBytes(decoded)
	if err != nil {
		return uuid.Nil, fmt.Errorf("invalid database public id: %w", err)
	}
	return result, nil
}

func databaseString(value any) string {
	switch typed := value.(type) {
	case string:
		return typed
	case []byte:
		return string(typed)
	case nil:
		return ""
	default:
		return fmt.Sprint(typed)
	}
}
