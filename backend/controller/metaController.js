import Booking from '../model/Booking.js';
import Service from '../model/Service.js';
import ProviderService from '../model/ProviderService.js';
import User from '../model/User.js';

export async function getDynamicCategories(_req, res, next) {
  try {
    const [serviceCats, providerCats] = await Promise.all([
      Service.distinct('category', { isActive: true }),
      User.distinct('category', { role: 'Provider', category: { $ne: '' } }),
    ]);

    const categories = Array.from(
      new Set([...serviceCats, ...providerCats].map((c) => String(c).trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    return res.status(200).json({ categories });
  } catch (error) {
    next(error);
  }
}

export async function getDynamicAreas(_req, res, next) {
  try {
    const [offeringAreas, userAreas, userPrimaryAreas] = await Promise.all([
      ProviderService.distinct('areasServed', { isActive: true }),
      User.distinct('areasServed', { areasServed: { $exists: true, $ne: [] } }),
      User.distinct('area', { area: { $ne: '' } }),
    ]);

    const areas = Array.from(
      new Set(
        [...offeringAreas, ...userAreas, ...userPrimaryAreas]
          .map((a) => String(a).trim())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));

    return res.status(200).json({ areas });
  } catch (error) {
    next(error);
  }
}

export async function getMarketplacePreview(_req, res, next) {
  try {
    const [
      activeServicesCount,
      verifiedProviders,
      completedBookingsCount,
      serviceCats,
      offeringAreas,
      catalogueServices,
    ] = await Promise.all([
      ProviderService.countDocuments({ isActive: true }),
      User.find({
        role: 'Provider',
        isBlocked: false,
        isVerified: true,
        verificationStatus: 'Approved',
      })
        .select('_id name area category ratingAverage ratingCount')
        .lean(),
      Booking.countDocuments({ status: 'Completed' }),
      Service.distinct('category', { isActive: true }),
      ProviderService.distinct('areasServed', { isActive: true }),
      Service.find({ isActive: true }).select('_id name category minPrice maxPrice durationMinutes').lean(),
    ]);

    const verifiedProviderIds = verifiedProviders.map((p) => p._id);

    const rawOfferings = verifiedProviderIds.length
      ? await ProviderService.find({
          isActive: true,
          provider: { $in: verifiedProviderIds },
        })
          .populate('service', 'name title category description durationMinutes isActive')
          .populate('provider', 'name area isVerified ratingAverage ratingCount')
          .sort({ createdAt: -1 })
          .limit(6)
          .lean()
      : [];

    const featuredOfferings = rawOfferings
      .filter((off) => off.service && off.service.isActive !== false && off.provider)
      .map((off) => ({
        _id: off._id,
        title: off.service.name || off.service.title,
        category: off.service.category,
        description: off.customDescription || off.service.description,
        price: off.price,
        durationMinutes: off.durationMinutes || off.service.durationMinutes || 60,
        areasServed: off.areasServed || [],
        provider: {
          name: off.provider.name,
          area: off.provider.area,
          isVerified: Boolean(off.provider.isVerified),
          ratingAverage: off.provider.ratingAverage || 0,
          ratingCount: off.provider.ratingCount || 0,
        },
      }));

    return res.status(200).json({
      stats: {
        activeOfferingsCount: featuredOfferings.length > 0 ? activeServicesCount : 0,
        catalogueCount: catalogueServices.length,
        verifiedProvidersCount: verifiedProviders.length,
        completedBookingsCount,
        areasCount: offeringAreas.length,
      },
      categories: serviceCats.sort((a, b) => a.localeCompare(b)),
      areas: offeringAreas.sort((a, b) => a.localeCompare(b)),
      cataloguePreview: catalogueServices.slice(0, 6),
      featuredOfferings,
    });
  } catch (error) {
    next(error);
  }
}
